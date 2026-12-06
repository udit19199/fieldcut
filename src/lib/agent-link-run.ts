import { describeTimeline, frameDataUrl } from "./agent";
import { falKey, generate, Jobs } from "./agent-jobs";
import type { Editor, TimelineState } from "./contract";
import type { LabResult } from "./hooklab";
import { asMcp, EDIT_PREFIX, planGeneration, type RelayCommand, type RelayOutcome } from "./mcp-tools";
import type { EditSession } from "./session";

export type LinkBook = {
  jobs: Jobs;
  revision: number;
  checked: number;
  json: string;
  undo: Uint8Array[];
};

export type RunOutcome = { outcome: RelayOutcome; frameUrl?: string };

type Args = Record<string, unknown>;

const ANYTIME = ["editor_status", "jobs_wait"];
const NO_CLIP = [...ANYTIME, "generate_video", "generate_image", "media_to_editor"];

export function newBook(): LinkBook {
  return { jobs: new Jobs(), revision: 0, checked: -1, json: "", undo: [] };
}

export function noteTimeline(book: LinkBook, timeline: TimelineState): void {
  const json = JSON.stringify(timeline);
  if (json === book.json) return;
  book.json = json;
  book.revision += 1;
}

const verified = (book: LinkBook) => (book.checked === book.revision ? "frame_checked" : "not_checked");

function edited(book: LinkBook, timeline: TimelineState): RelayOutcome {
  noteTimeline(book, timeline);
  return { ok: true, result: { ok: true, revision: book.revision, timeline, verified: verified(book) } };
}

const fail = (error: string): RelayOutcome => ({ ok: false, error: asMcp(error) });

function conflict(book: LinkBook, args: Args): RelayOutcome | null {
  if (args.expected_revision === undefined || args.expected_revision === book.revision) return null;
  return fail(
    `conflict: the timeline is at revision ${book.revision}, not ${String(args.expected_revision)}. Nothing was changed. Call sequence_inspect and retry.`,
  );
}

const withoutRevision = (args: Args): Args =>
  Object.fromEntries(Object.entries(args).filter(([key]) => key !== "expected_revision"));

function hookResult(result: LabResult): Record<string, unknown> {
  return {
    openings: result.variants.map((variant) => ({
      id: variant.id,
      label: variant.label,
      status: variant.status,
      rank: variant.rank,
      standing: variant.standing ?? null,
      idea: variant.idea,
      ...variant.hook,
    })),
    ranked_by: result.rankedBy,
    rationale: result.rationale,
    next: "Call apply_hook with an id to keep one opening.",
  };
}

async function batch(editor: Editor, book: LinkBook, args: Args): Promise<RelayOutcome> {
  const steps = args.steps as { tool: string; args: Args }[];
  const stop = args.stop_on_error !== false;
  const before = await editor.snapshot();
  const results: { tool: string; ok: boolean; error?: string }[] = [];
  for (const [index, step] of steps.entries()) {
    const outcome = await editor.run(step.tool, step.args);
    results.push(
      outcome.ok
        ? { tool: step.tool, ok: true }
        : { tool: step.tool, ok: false, error: asMcp(outcome.error) },
    );
    if (!outcome.ok && stop) {
      await editor.restore(before);
      book.undo = [];
      return {
        ok: false,
        error: `Step ${index + 1} (${step.tool}) failed: ${asMcp(outcome.error)}. The batch was rolled back and the timeline is as before; undo history from before the batch was reset.`,
      };
    }
  }
  const completed = results.filter((result) => result.ok).length;
  book.undo.push(before);
  const done = edited(book, await editor.inspect());
  if (!done.ok) return done;
  return { ok: true, result: { ...done.result, completed, failed: results.length - completed, results } };
}

export async function runCommand(
  session: EditSession,
  book: LinkBook,
  command: RelayCommand,
): Promise<RunOutcome> {
  const { tool, args } = command;
  const { link } = session;
  const editor = link.editor();
  if (!editor) return { outcome: fail("The editor in the tab has not started yet. Wait a few seconds.") };
  if (!ANYTIME.includes(tool) && link.busy()) {
    return {
      outcome: fail(
        `The editor tab is busy (${session.status === "exporting" ? "exporting" : "working"}). Wait, or call jobs_wait for your job, then retry.`,
      ),
    };
  }
  if (!NO_CLIP.includes(tool) && !session.clip) {
    return {
      outcome: fail("No clip is open in the editor. Ask the person to open one, or use media_to_editor."),
    };
  }

  if (tool === "editor_status") {
    return {
      outcome: {
        ok: true,
        result: {
          connected: true,
          clip: session.clip?.name ?? null,
          duration_s: session.timeline?.durationS ?? null,
          revision: book.revision,
          verified: verified(book),
          busy: link.busy(),
        },
      },
    };
  }
  if (tool === "sequence_inspect") {
    const timeline = await editor.inspect();
    noteTimeline(book, timeline);
    return {
      outcome: {
        ok: true,
        result: {
          summary: describeTimeline(timeline),
          revision: book.revision,
          verified: verified(book),
          timeline,
        },
      },
    };
  }
  if (tool === "render_frame") {
    const seconds = Number(args.seconds);
    const url = await frameDataUrl(await editor.frame(seconds), 960);
    book.checked = book.revision;
    return {
      frameUrl: url,
      outcome: {
        ok: true,
        result: { seconds, revision: book.revision, verified: "frame_checked" },
        image: { data: url.slice(url.indexOf(",") + 1), mimeType: "image/jpeg" },
      },
    };
  }
  if (tool === "jobs_wait") {
    const timeout = typeof args.timeout_seconds === "number" ? args.timeout_seconds : 15;
    return { outcome: { ok: true, result: await book.jobs.wait(args.jobs as string[], timeout) } };
  }
  if (tool.startsWith(EDIT_PREFIX) || tool === "undo" || tool === "command_batch") {
    const clash = conflict(book, args);
    if (clash) return { outcome: clash };
  }
  if (tool.startsWith(EDIT_PREFIX)) {
    const before = await editor.snapshot();
    const outcome = await link.act("busy", (live) =>
      live.run(tool.slice(EDIT_PREFIX.length), withoutRevision(args)),
    );
    if (!outcome.ok) return { outcome: fail(outcome.error) };
    book.undo.push(before);
    return { outcome: edited(book, await editor.inspect()) };
  }
  if (tool === "undo") {
    const project = book.undo.pop();
    const timeline = await link.act("busy", (live) => (project ? live.restore(project) : live.undo()));
    return { outcome: edited(book, timeline) };
  }
  if (tool === "command_batch") return { outcome: await link.act("busy", (live) => batch(live, book, args)) };
  if (tool === "export_video") {
    const duration = session.timeline?.durationS ?? 0;
    const range =
      args.start_s === undefined && args.end_s === undefined
        ? null
        : { startS: Number(args.start_s ?? 0), endS: Number(args.end_s ?? duration) };
    if (range && range.endS <= range.startS) return { outcome: fail("end_s must be after start_s.") };
    const job_id = book.jobs.start("export", async (progress) => {
      const video = await link.act("exporting", (live) => link.exportRange(live, range, progress));
      return {
        result: {
          size_bytes: video.size,
          duration_s: range ? range.endS - range.startS : duration,
          where:
            "The MP4 stays in the editor tab. The person downloads it from the Export panel; it is not uploaded anywhere.",
        },
      };
    });
    return { outcome: { ok: true, result: { job_id, status: "running" } } };
  }
  if (tool === "cut_hooks") {
    const brief = typeof args.brief === "string" ? args.brief : session.brief;
    if (!brief.trim()) return { outcome: fail("Give a brief: the product, audience and offer.") };
    if (typeof args.brief === "string") session.setBrief(brief);
    const job_id = book.jobs.start("hooks", async () => {
      const result = await link.act("busy", (live, signal) => link.cutHooks(live, signal, brief));
      book.undo = [];
      return { result: hookResult(result) };
    });
    return { outcome: { ok: true, result: { job_id, status: "running" } } };
  }
  if (tool === "apply_hook") {
    const project = link.variant(String(args.id));
    if (!project) return { outcome: fail(`There is no opening ${String(args.id)}. Run cut_hooks first.`) };
    const timeline = await link.act("busy", (live) => live.restore(project));
    book.undo = [];
    return { outcome: edited(book, timeline) };
  }
  if (tool === "generate_video" || tool === "generate_image") {
    const key = falKey();
    if (!key) {
      return {
        outcome: fail(
          "No fal.ai key is saved in this browser. Ask the person to add one on the Create page (the key menu), then try again.",
        ),
      };
    }
    const plan = planGeneration(tool, args);
    if (typeof plan === "string") return { outcome: fail(plan) };
    const job_id = book.jobs.start(tool === "generate_video" ? "video" : "image", (progress) =>
      generate(plan, key, progress),
    );
    return {
      outcome: {
        ok: true,
        result: { job_id, status: "queued", model: plan.model.id, cost_usd: plan.costUsd },
      },
    };
  }
  if (tool === "media_to_editor") {
    const id = String(args.job_id);
    const clip = book.jobs.clip(id);
    if (!clip) {
      const status = book.jobs.view(id)?.status;
      return {
        outcome: fail(
          status ? `Job ${id} is ${status}, not completed. Call jobs_wait.` : `Unknown job ${id}.`,
        ),
      };
    }
    if (clip.durationS === 0) return { outcome: fail("That job made an image; only videos can be loaded.") };
    await link.act("busy", (live) => link.openClip(live, clip));
    book.undo = [];
    return { outcome: edited(book, await editor.inspect()) };
  }
  return { outcome: fail(`The tab does not know the tool ${tool}.`) };
}
