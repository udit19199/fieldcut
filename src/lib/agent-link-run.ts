import { describeTimeline, frameDataUrl } from "./agent";
import { falKey, generate, Jobs } from "./agent-jobs";
import type { Editor, JsonObject, TimelineState } from "./contract";
import type { LabResult } from "./hooklab";
import {
  asMcp,
  EDIT_PREFIX,
  isEdit,
  planGeneration,
  type RelayCommand,
  type RelayOutcome,
  type TabArgs,
} from "./mcp-tools";
import type { EditSession } from "./session";

export type LinkBook = {
  jobs: Jobs;
  revision: number;
  checked: number;
  json: string;
  undo: Uint8Array[];
};

export type RunOutcome = { outcome: RelayOutcome; frameUrl?: string };

const ANYTIME: string[] = ["editor_status", "jobs_wait"];
const NO_CLIP: string[] = [...ANYTIME, "generate_video", "generate_image", "media_to_editor"];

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

function edited(book: LinkBook, timeline: TimelineState): RelayOutcome & { ok: true } {
  noteTimeline(book, timeline);
  return { ok: true, result: { ok: true, revision: book.revision, timeline, verified: verified(book) } };
}

const fail = (error: string): RelayOutcome => ({ ok: false, error: asMcp(error) });

const ok = (result: JsonObject): RunOutcome => ({ outcome: { ok: true, result } });

function conflict(book: LinkBook, args: { expected_revision?: number }): RelayOutcome | null {
  if (args.expected_revision === undefined || args.expected_revision === book.revision) return null;
  return fail(
    `conflict: the timeline is at revision ${book.revision}, not ${args.expected_revision}. Nothing was changed. Call sequence_inspect and retry.`,
  );
}

function hookResult(result: LabResult): JsonObject {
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

async function batch(editor: Editor, book: LinkBook, args: TabArgs["command_batch"]): Promise<RelayOutcome> {
  const stop = args.stop_on_error !== false;
  const before = await editor.snapshot();
  const results: { tool: string; ok: boolean; error?: string }[] = [];
  for (const [index, step] of args.steps.entries()) {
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
  return { ok: true, result: { ...done.result, completed, failed: results.length - completed, results } };
}

export async function runCommand(
  session: EditSession,
  book: LinkBook,
  command: RelayCommand,
): Promise<RunOutcome> {
  const { link } = session;
  const editor = link.editor();
  if (!editor) return { outcome: fail("The editor in the tab has not started yet. Wait a few seconds.") };
  if (!ANYTIME.includes(command.tool) && link.busy()) {
    return {
      outcome: fail(
        `The editor tab is busy (${session.status === "exporting" ? "exporting" : "working"}). Wait, or call jobs_wait for your job, then retry.`,
      ),
    };
  }
  if (!NO_CLIP.includes(command.tool) && !session.clip) {
    return {
      outcome: fail("No clip is open in the editor. Ask the person to open one, or use media_to_editor."),
    };
  }

  if (isEdit(command)) {
    const clash = conflict(book, command.args);
    if (clash) return { outcome: clash };
    const { expected_revision, ...args } = command.args;
    const before = await editor.snapshot();
    const outcome = await link.act("busy", (live) => live.run(command.tool.slice(EDIT_PREFIX.length), args));
    if (!outcome.ok) return { outcome: fail(outcome.error) };
    book.undo.push(before);
    return { outcome: edited(book, await editor.inspect()) };
  }

  switch (command.tool) {
    case "editor_status":
      return ok({
        connected: true,
        clip: session.clip?.name ?? null,
        duration_s: session.timeline?.durationS ?? null,
        revision: book.revision,
        verified: verified(book),
        busy: link.busy(),
      });
    case "sequence_inspect": {
      const timeline = await editor.inspect();
      noteTimeline(book, timeline);
      return ok({
        summary: describeTimeline(timeline),
        revision: book.revision,
        verified: verified(book),
        timeline,
      });
    }
    case "render_frame": {
      const { seconds } = command.args;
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
    case "jobs_wait":
      return ok(await book.jobs.wait(command.args.jobs, command.args.timeout_seconds ?? 15));
    case "undo": {
      const clash = conflict(book, command.args);
      if (clash) return { outcome: clash };
      const project = book.undo.pop();
      const timeline = await link.act("busy", (live) => (project ? live.restore(project) : live.undo()));
      return { outcome: edited(book, timeline) };
    }
    case "command_batch": {
      const { args } = command;
      const clash = conflict(book, args);
      if (clash) return { outcome: clash };
      return { outcome: await link.act("busy", (live) => batch(live, book, args)) };
    }
    case "export_video": {
      const { start_s, end_s } = command.args;
      const duration = session.timeline?.durationS ?? 0;
      const range =
        start_s === undefined && end_s === undefined
          ? null
          : { startS: start_s ?? 0, endS: end_s ?? duration };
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
      return ok({ job_id, status: "running" });
    }
    case "cut_hooks": {
      const brief = command.args.brief ?? session.brief;
      if (!brief.trim()) return { outcome: fail("Give a brief: the product, audience and offer.") };
      if (command.args.brief !== undefined) session.setBrief(brief);
      const job_id = book.jobs.start("hooks", async () => {
        const result = await link.act("busy", (live, signal) => link.cutHooks(live, signal, brief));
        book.undo = [];
        return { result: hookResult(result) };
      });
      return ok({ job_id, status: "running" });
    }
    case "apply_hook": {
      const { id } = command.args;
      const project = link.variant(id);
      if (!project) return { outcome: fail(`There is no opening ${id}. Run cut_hooks first.`) };
      const timeline = await link.act("busy", (live) => live.restore(project));
      book.undo = [];
      return { outcome: edited(book, timeline) };
    }
    case "generate_video":
    case "generate_image": {
      const key = falKey();
      if (!key) {
        return {
          outcome: fail(
            "No fal.ai key is saved in this browser. Ask the person to add one on the Create page (the key menu), then try again.",
          ),
        };
      }
      const planned = planGeneration(command);
      if (!planned.ok) return { outcome: fail(planned.error) };
      const { plan } = planned;
      const job_id = book.jobs.start(command.tool === "generate_video" ? "video" : "image", (progress) =>
        generate(plan, key, progress),
      );
      return ok({ job_id, status: "queued", model: plan.model.id, cost_usd: plan.costUsd });
    }
    case "media_to_editor": {
      const id = command.args.job_id;
      const clip = book.jobs.clip(id);
      if (!clip) {
        const status = book.jobs.view(id)?.status;
        return {
          outcome: fail(
            status ? `Job ${id} is ${status}, not completed. Call jobs_wait.` : `Unknown job ${id}.`,
          ),
        };
      }
      if (clip.durationS === 0)
        return { outcome: fail("That job made an image; only videos can be loaded.") };
      await link.act("busy", (live) => link.openClip(live, clip));
      book.undo = [];
      return { outcome: edited(book, await editor.inspect()) };
    }
  }
}
