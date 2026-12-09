import type { JsonObject } from "@/lib/contract";
import type { McpCall, ServerArgs, ServerCall, TabCall } from "@/lib/mcp-tools";

import type { Agent } from "./agent-auth";
import { HttpError } from "./http";
import { addProject, ownsProject } from "./projects";
import { dailyAvailable, takeDaily, takeWindow } from "./rate-limit";
import { capUsd, ledger, refund, reserve, settle, spentTodayUsd } from "./spend";
import { MAX_STORY_USD, planStory, renderStory, storyCostUsd } from "./story";
import { saveExport, studio } from "./studio";
import { listKeys, readKey } from "./vault";

type ContentBlock = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

export interface CallToolResult {
  content: ContentBlock[];
  structuredContent?: JsonObject;
  isError?: boolean;
}

export type Target = { agent: Agent };

const DAILY_CREATES = 30;
const PAID_PER_MINUTE = 10;
const DEFAULT_SECONDS = 20;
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

export const noFalKey = (origin: string) =>
  `Add your fal.ai key in Fieldcut settings first: ${origin}/settings. Keys are entered on the site only, never through an agent.`;

const onServer: {
  [K in keyof ServerArgs]: (args: ServerArgs[K], origin: string, agent: Agent) => Promise<CallToolResult>;
} = {
  open_editor: async (args, origin) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(args)) {
      if (value) {
        params.set(key, value);
      }
    }
    return done({
      url: `${origin}/edit${params.size ? `?${params}` : ""}`,
      next: "Give the person the URL. Edit the project with the edit_ tools and render_frame.",
    });
  },
  create_video: async (args, origin, { userId }) => {
    const fal = readKey(userId, "fal");
    if (!fal) {
      return failed(noFalKey(origin));
    }
    if (!takeWindow("paid", userId, PAID_PER_MINUTE, 60_000)) {
      return failed(
        `Fieldcut starts at most ${PAID_PER_MINUTE} paid jobs a minute per account. Wait a minute and retry.`,
      );
    }
    if (!dailyAvailable("create", userId, DAILY_CREATES)) {
      return failed(`This account made its ${DAILY_CREATES} videos for today. Try again tomorrow.`);
    }
    const llm = readKey(userId, "opencode");
    const spend = reserve(userId, "create_video", args.idea, MAX_STORY_USD);
    let project = "";
    return await Promise.resolve()
      .then(() => {
        takeDaily("create", userId, DAILY_CREATES);
        project = addProject(userId, args.idea);
        return studio.create(project, {
          prepare: async () => {
            const plan = await planStory(args.idea, args.seconds ?? DEFAULT_SECONDS, project, llm).catch(
              (error: Error) => {
                refund(spend);
                throw error;
              },
            );
            return await renderStory(plan, fal).then(
              (media) => {
                settle(spend, media.falCostUsd);
                return media;
              },
              (error: Error) => {
                settle(spend, storyCostUsd(plan));
                throw error;
              },
            );
          },
          save: async (base64) => `${origin}/api/studio/${await saveExport(base64)}`,
        });
      })
      .then(
        (job_id) =>
          done({
            project,
            job_id,
            next: "Call jobs_wait with this project and job_id until all_terminal; the result has video_url. Then edit the project (sequence_inspect, edit_*, render_frame) and call export_video for a new video_url.",
          }),
        (error: Error) => {
          refund(spend);
          return failed(`Fieldcut could not start the video: ${error.message}`);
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

async function callAccount(
  agent: Agent,
  origin: string,
  call: McpCall,
  timeoutS: number,
): Promise<CallToolResult> {
  if (isServer(call)) {
    return await runServer(call, origin, agent);
  }
  const { project, ...args } = call.args as JsonObject & { project: string };
  if (!ownsProject(agent.userId, project) || !studio.has(project)) {
    return failed("No open project with that id on this account. Make one with create_video.");
  }
  const command = {
    ...({ tool: call.tool, args } as TabCall),
    id: crypto.randomUUID(),
    client: agent.client,
  };
  return outcomeOf(await studio.call(project, command, timeoutS * 1000));
}

export async function callTool(
  target: Target,
  origin: string,
  call: McpCall,
  timeoutS: number,
): Promise<CallToolResult> {
  return await callAccount(target.agent, origin, call, timeoutS).catch((error: Error) => {
    if (error instanceof HttpError) {
      return failed(error.message);
    }
    throw error;
  });
}
