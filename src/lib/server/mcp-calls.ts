import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { GalleryItem, JsonObject } from "@/lib/contract";
import type { McpCall, ServerArgs, ServerCall, TabCall } from "@/lib/mcp-tools";
import { MODELS, maxPriceUsd } from "@/lib/models";
import { CAMERA_PRESETS, withPreset } from "@/lib/presets";

import type { Agent } from "./agent-auth";
import { cancelGeneration, isGenJob, startGeneration, waitGeneration } from "./gen-jobs";
import { HttpError } from "./http";
import type { MediaRow } from "./media";
import { addMedia, deleteMedia, getMedia, listMedia, MEDIA_TYPES, mediaBytes, mediaUrl } from "./media";
import { safeFetch } from "./net";
import {
  addProject,
  deleteProject,
  getProject,
  listProjects,
  ownsProject,
  projectEvents,
  recordEvent,
  renameProject,
} from "./projects";
import { dailyAvailable, takeDaily, takeWindow } from "./rate-limit";
import { relay } from "./relay";
import { serial } from "./serial";
import { capUsd, ledger, refund, reserve, settle, spentTodayUsd } from "./spend";
import { MAX_STORY_USD, planStory, renderStory, storyCostUsd } from "./story";
import { studio } from "./studio";
import { checkGenInput, findModel } from "./validate";
import { listKeys, readKey } from "./vault";
import { bridge, checkClip, keepStory, openProject, saveFrame } from "./workspace";

type ContentBlock = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

export interface CallToolResult {
  content: ContentBlock[];
  structuredContent?: JsonObject;
  isError?: boolean;
}

export type Target = { session: string } | { agent: Agent };

const DAILY_CALLS = 600;
const DAILY_CREATES = 30;
const PAID_PER_MINUTE = 10;
const DEFAULT_SECONDS = 20;
const IMPORT_LIMITS = { maxBytes: 200_000_000, types: MEDIA_TYPES, timeoutMs: 120_000 };
const QUIET = new Set(["jobs_wait", "editor_status"]);
export const LIMITS = {
  calls_per_minute: 120,
  paid_jobs_per_minute: PAID_PER_MINUTE,
  videos_per_day: DAILY_CREATES,
};

const done = (result: JsonObject): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(result) }],
  structuredContent: result,
});

const failed = (text: string): CallToolResult => ({ content: [{ type: "text", text }], isError: true });

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

const connectHelp = (origin: string) =>
  `Open ${origin}/edit, click Connect an agent, and add the server with the command shown there (claude mcp add --transport http fieldcut ${origin}/mcp/<session>). Each editor tab has its own link.`;

export const noFalKey = (origin: string) =>
  `Add your fal.ai key in Fieldcut settings first: ${origin}/settings. Keys are entered on the site only, never through an agent.`;

const watchUrl = (origin: string, project: string) => `${origin}/projects/${project}`;

const mediaView = (origin: string, row: MediaRow): JsonObject => ({ ...row, url: mediaUrl(origin, row.id) });

const opened = (origin: string, project: string, job_id: string) =>
  done({
    project,
    job_id,
    watch_url: watchUrl(origin, project),
    next: "Call jobs_wait with this project and job_id until all_terminal. Then edit with sequence_inspect, edit_* and render_frame, and export with export_video.",
  });

function paidStart(userId: string): void {
  if (!takeWindow("paid", userId, PAID_PER_MINUTE, 60_000)) {
    throw new HttpError(
      429,
      `Fieldcut starts at most ${PAID_PER_MINUTE} paid jobs a minute per account. Wait a minute and retry.`,
    );
  }
}

type ServerTool<K extends keyof ServerArgs> = (
  args: ServerArgs[K],
  origin: string,
  agent: Agent,
) => Promise<CallToolResult>;

const onServer: { [K in keyof ServerArgs]: ServerTool<K> } = {
  open_editor: async (args, origin) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(args)) {
      if (value) {
        params.set(key, value);
      }
    }
    return done({
      url: `${origin}/edit${params.size ? `?${params}` : ""}`,
      next: "Ask the person to open the URL, click Connect an agent, and run the command shown. Then call editor_status.",
    });
  },
  create_video: async (args, origin, { userId }) => {
    const fal = readKey(userId, "fal");
    if (!fal) {
      return failed(noFalKey(origin));
    }
    paidStart(userId);
    if (!dailyAvailable("create", userId, DAILY_CREATES)) {
      return failed(`This account made its ${DAILY_CREATES} videos for today. Try again tomorrow.`);
    }
    const llm = readKey(userId, "opencode");
    const spend = reserve(userId, "create_video", args.idea, MAX_STORY_USD);
    let project = "";
    const prepare = async () => {
      const plan = await planStory(args.idea, args.seconds ?? DEFAULT_SECONDS, project, llm).catch(
        (error: Error) => {
          refund(spend);
          throw error;
        },
      );
      const story = await renderStory(plan, fal).catch((error: Error) => {
        settle(spend, storyCostUsd(plan));
        throw error;
      });
      settle(spend, story.falCostUsd);
      await keepStory(userId, project, story);
      return { kind: "story" as const, story, render: true, replay: [] };
    };
    return await Promise.resolve()
      .then(() => {
        if (!takeDaily("create", userId, DAILY_CREATES)) {
          throw new HttpError(
            429,
            `This account made its ${DAILY_CREATES} videos for today. Try again tomorrow.`,
          );
        }
        project = addProject(userId, args.idea, { kind: "pending" });
        return studio.create(project, bridge(userId, origin, project, prepare));
      })
      .then(
        (job_id) => opened(origin, project, job_id),
        (error: Error) => {
          refund(spend);
          return failed(
            error instanceof HttpError
              ? error.message
              : "Fieldcut could not start the video. Try again in a few minutes.",
          );
        },
      );
  },
  account_status: async (_args, _origin, { userId, scopes, client }) =>
    done({
      keys: listKeys(userId),
      daily_cap_usd: capUsd(userId),
      spent_today_usd: spentTodayUsd(userId),
      permissions: [...scopes].filter((scope) => scope.startsWith("fieldcut:")),
      connection: client,
      limits: LIMITS,
    }),
  spend_ledger: async (args, _origin, { userId }) => done(ledger(userId, args.days ?? 1)),
  list_models: async () =>
    done({
      models: MODELS.map((model) => ({
        id: model.id,
        label: model.label,
        kind: model.kind,
        durations_s: model.durations,
        aspects: model.aspects,
        resolutions: model.resolutions,
        start_image: model.kind === "image-to-video" ? "required" : "none",
        max_price_usd: Math.max(
          ...model.resolutions.map((resolution) =>
            maxPriceUsd(model, {
              prompt: "",
              resolution,
              aspect: "",
              durationS: Math.max(1, ...model.durations),
            }),
          ),
        ),
      })),
      camera: CAMERA_PRESETS.map(({ id, label }) => ({ id, label })),
    }),
  generate_media: async (args, origin, { userId }) => {
    if (!readKey(userId, "fal")) {
      return failed(noFalKey(origin));
    }
    const model = findModel(args.model);
    const preset = CAMERA_PRESETS.find((entry) => entry.id === args.camera) ?? null;
    const image = args.start_image ? await mediaBytes(userId, args.start_image) : null;
    if (image && image.row.kind !== "image") {
      return failed("start_image must be an image media id.");
    }
    const input = checkGenInput(model, {
      prompt: model.kind === "text-to-image" ? args.prompt : withPreset(args.prompt, null, preset),
      durationS:
        model.kind === "text-to-image"
          ? 0
          : (args.duration_s ?? (model.durations.includes(5) ? 5 : model.durations[0])),
      aspect: args.aspect ?? model.aspects[0],
      resolution: args.resolution ?? model.resolutions[0],
      ...(image ? { imageUrl: `data:${image.row.type};base64,${image.bytes.toString("base64")}` } : {}),
    });
    const job_id = await startGeneration(userId, model.id, input, args.variations ?? 1);
    return done({
      job_id,
      next: "Call jobs_wait with this job_id (no project) until all_terminal; the result lists the new media.",
    });
  },
  cancel_job: async (args, origin, { userId }) =>
    done(await cancelGeneration(userId, args.job, (id) => mediaUrl(origin, id))),
  list_media: async (args, origin, { userId }) =>
    done({
      media: listMedia(userId, args.kind ?? null, args.before ?? null, args.limit ?? 30).map((row) =>
        mediaView(origin, row),
      ),
    }),
  get_media: async (args, origin, { userId }) => done(mediaView(origin, getMedia(userId, args.media))),
  import_media: async (args, origin, { userId }) => {
    const { bytes, type } = await serial(
      `import:${userId}`,
      async () => await safeFetch(args.url, IMPORT_LIMITS),
    );
    const url = new URL(args.url);
    return done(
      mediaView(
        origin,
        await addMedia(userId, bytes, type, { origin: "imported", prompt: `${url.origin}${url.pathname}` }),
      ),
    );
  },
  delete_media: async (args, _origin, { userId }) => {
    await deleteMedia(userId, args.media);
    return done({ deleted: args.media });
  },
  create_project: async (args, origin, { userId }) => {
    if (!args.media === !args.sample) {
      return failed("Give either media (a video id from list_media) or sample.");
    }
    if (args.media) {
      checkClip(userId, args.media);
    }
    const project = addProject(
      userId,
      args.name ?? (args.sample ? "Sample advert" : "Untitled project"),
      args.media ? { kind: "clip", media: args.media } : { kind: "sample", sample: "car-fragrance" },
    );
    return opened(origin, project, await openProject(userId, origin, project));
  },
  list_projects: async (_args, origin, { userId }) =>
    done({
      projects: listProjects(userId).map((row) => ({
        ...row,
        open: studio.has(row.id),
        watch_url: watchUrl(origin, row.id),
      })),
    }),
  get_project: async (args, origin, { userId }) => {
    const project = getProject(userId, args.project);
    const exports = projectEvents(args.project).flatMap((event) =>
      event.tool === "export" ? [{ ...event.args, at: event.created_at }] : [],
    );
    return done({
      id: project.id,
      name: project.name,
      created_at: project.created_at,
      source: project.source.kind,
      open: studio.has(project.id),
      exports,
      watch_url: watchUrl(origin, project.id),
    });
  },
  rename_project: async (args, _origin, { userId }) => {
    renameProject(userId, args.project, args.name);
    return done({ project: args.project, name: args.name });
  },
  delete_project: async (args, _origin, { userId }) => {
    deleteProject(userId, args.project);
    await studio.close(args.project);
    return done({ deleted: args.project });
  },
  project_history: async (args, _origin, { userId }) => {
    getProject(userId, args.project);
    return done({ events: projectEvents(args.project, args.after ?? 0) });
  },
  list_gallery: async () => {
    const items = JSON.parse(
      await readFile(join(process.cwd(), "public", "samples", "gallery.json"), "utf-8"),
    ) as GalleryItem[];
    return done({ items: items.map((item) => ({ ...item })) });
  },
};

const isServer = (call: McpCall): call is ServerCall => call.tool in onServer;

const runServer = async <K extends keyof ServerArgs>(
  call: { tool: K; args: ServerArgs[K] },
  origin: string,
  agent: Agent,
) => await onServer[call.tool](call.args, origin, agent);

const outcomeOf = (outcome: Awaited<ReturnType<typeof studio.call>>): CallToolResult => {
  if (!outcome.ok) {
    return failed(outcome.error);
  }
  const result = done(outcome.result);
  if (outcome.image) {
    result.content.unshift({ type: "image", ...outcome.image });
  }
  return result;
};

const summaryOf = (tool: string, args: JsonObject, result: CallToolResult): string => {
  if (result.isError) {
    return `${tool} failed: ${result.content.at(-1)?.type === "text" ? (result.content.at(-1) as { text: string }).text : ""}`;
  }
  const revision = result.structuredContent?.revision;
  return `${tool} ${JSON.stringify(args).slice(0, 160)}${typeof revision === "number" ? ` → revision ${revision}` : ""}`;
};

async function callProject(
  agent: Agent,
  origin: string,
  call: TabCall & { args: JsonObject },
  timeoutS: number,
) {
  const { project, ...args } = call.args as JsonObject & { project?: string };
  if (!project) {
    if (call.tool !== "jobs_wait") {
      return failed("Pass project.");
    }
    const ids = (args.jobs as string[]).filter(isGenJob);
    if (ids.length !== (args.jobs as string[]).length) {
      return failed("Pass project with jobs from export_video, cut_hooks, create_video or create_project.");
    }
    return done(
      await waitGeneration(agent.userId, ids, Number(args.timeout_seconds ?? 15), (id) =>
        mediaUrl(origin, id),
      ),
    );
  }
  if (!ownsProject(agent.userId, project)) {
    return failed("No project with that id on this account. Call list_projects for ids.");
  }
  if (!studio.has(project)) {
    const job = await openProject(agent.userId, origin, project);
    return failed(
      `This project was closed after being idle; Fieldcut is reopening it from its history (job ${job}). Call jobs_wait with this project and job, then retry.`,
    );
  }
  const command = {
    ...({ tool: call.tool, args } as TabCall),
    id: crypto.randomUUID(),
    client: agent.client,
  };
  const result = outcomeOf(await studio.call(project, command, timeoutS * 1000));
  const image = result.content.find((block) => block.type === "image");
  if (image?.type === "image") {
    await saveFrame(project, image.data);
  }
  if (!QUIET.has(call.tool)) {
    const revision = result.structuredContent?.revision;
    recordEvent(project, {
      actor: agent.client,
      tool: call.tool,
      args,
      summary: summaryOf(call.tool, args, result),
      revision: !result.isError && typeof revision === "number" ? revision : null,
    });
  }
  return result;
}

async function callAccount(
  agent: Agent,
  origin: string,
  call: McpCall,
  timeoutS: number,
): Promise<CallToolResult> {
  if (isServer(call)) {
    return await runServer(call, origin, agent);
  }
  return await callProject(agent, origin, call as TabCall & { args: JsonObject }, timeoutS);
}

async function callSession(
  session: string,
  origin: string,
  call: TabCall,
  timeoutS: number,
  req: Request,
): Promise<CallToolResult> {
  if (!relay.connected(session)) {
    if (call.tool === "editor_status") {
      return done({ connected: false, open_url: `${origin}/edit`, message: connectHelp(origin) });
    }
    return failed(`The Fieldcut editor tab for this link is not connected. ${connectHelp(origin)}`);
  }
  if (!takeDaily("mcp", hash(session), DAILY_CALLS)) {
    return failed(`This link reached its limit of ${DAILY_CALLS} calls today. Try again tomorrow.`);
  }
  const command = { ...call, id: crypto.randomUUID(), client: relay.client(session) ?? "MCP client" };
  return outcomeOf(await relay.call(session, command, timeoutS * 1000, req.signal));
}

export async function callTool(
  target: Target,
  origin: string,
  call: McpCall,
  timeoutS: number,
  req: Request,
): Promise<CallToolResult> {
  return await ("agent" in target
    ? callAccount(target.agent, origin, call, timeoutS)
    : callSession(target.session, origin, call as TabCall, timeoutS, req)
  ).catch((error: Error) => {
    if (error instanceof HttpError) {
      return failed(error.message);
    }
    throw error;
  });
}
