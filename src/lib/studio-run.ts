import { describeTimeline, frameDataUrl } from "./agent";
import { Jobs } from "./agent/jobs";
import type { Editor, JsonObject, TimelineState } from "./contract";
import type { LabResult } from "./hooklab";
import type { StudioCommand, StudioOutcome, TabArgs } from "./mcp-tools";
import { asMcp, EDIT_PREFIX, isEdit } from "./mcp-tools";

export interface RunBook {
  jobs: Jobs;
  revision: number;
  checked: number;
  json: string;
  undo: Uint8Array[];
}

export interface RunHost {
  status: "ready" | "busy" | "exporting";
  clip: { name: string } | null;
  timeline: TimelineState | null;
  brief: string;
  setBrief(brief: string): void;
  link: {
    editor(): Editor | null;
    busy(): boolean;
    act<T>(busy: "busy" | "exporting", job: (editor: Editor, signal: AbortSignal) => Promise<T>): Promise<T>;
    cutHooks(editor: Editor, signal: AbortSignal, brief: string): Promise<LabResult>;
    variant(id: string): Uint8Array | undefined;
    exportRange(
      editor: Editor,
      range: { startS: number; endS: number } | null,
      onProgress: (done: number) => void,
    ): Promise<Blob>;
    deliver(video: Blob): Promise<JsonObject>;
  };
}

export interface RunOutcome {
  outcome: StudioOutcome;
  frameUrl?: string;
}

const ANYTIME = new Set(["editor_status", "jobs_wait"]);

export function newBook(): RunBook {
  return { jobs: new Jobs(), revision: 0, checked: -1, json: "", undo: [] };
}

export function noteTimeline(book: RunBook, timeline: TimelineState): void {
  const json = JSON.stringify(timeline);
  if (json === book.json) {
    return;
  }
  book.json = json;
  book.revision += 1;
}

const verified = (book: RunBook) => (book.checked === book.revision ? "frame_checked" : "not_checked");

function edited(book: RunBook, timeline: TimelineState): StudioOutcome & { ok: true } {
  noteTimeline(book, timeline);
  return { ok: true, result: { ok: true, revision: book.revision, timeline, verified: verified(book) } };
}

const fail = (error: string): StudioOutcome & { ok: false } => ({ ok: false, error: asMcp(error) });

const ok = (result: JsonObject): RunOutcome => ({ outcome: { ok: true, result } });

function conflict(book: RunBook, args: { expected_revision?: number }): StudioOutcome | null {
  if (args.expected_revision === undefined || args.expected_revision === book.revision) {
    return null;
  }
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

async function batch(editor: Editor, book: RunBook, args: TabArgs["command_batch"]): Promise<StudioOutcome> {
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
  session: RunHost,
  book: RunBook,
  command: StudioCommand,
): Promise<RunOutcome> {
  const { link } = session;
  const editor = link.editor();
  if (!editor) {
    return { outcome: fail("The editor in the tab has not started yet. Wait a few seconds.") };
  }
  if (!ANYTIME.has(command.tool) && link.busy()) {
    const exporting = session.status === "exporting";
    return {
      outcome: {
        ...fail(
          `The editor tab is busy (${exporting ? "exporting" : "working"}). Wait, or call jobs_wait for your job, then retry.`,
        ),
        say: `${exporting ? "Export is" : "The editor is"} still running. Try again when it finishes.`,
      },
    };
  }
  if (!ANYTIME.has(command.tool) && !session.clip) {
    return { outcome: fail("No clip is open in the editor. Ask the person to open one.") };
  }

  if (isEdit(command)) {
    const clash = conflict(book, command.args);
    if (clash) {
      return { outcome: clash };
    }
    const { expected_revision, ...args } = command.args;
    const before = await editor.snapshot();
    const outcome = await link.act(
      "busy",
      async (live) => await live.run(command.tool.slice(EDIT_PREFIX.length), args),
    );
    if (!outcome.ok) {
      return { outcome: fail(outcome.error) };
    }
    book.undo.push(before);
    return { outcome: edited(book, await editor.inspect()) };
  }

  switch (command.tool) {
    case "editor_status": {
      return ok({
        connected: true,
        clip: session.clip?.name ?? null,
        duration_s: session.timeline?.durationS ?? null,
        revision: book.revision,
        verified: verified(book),
        busy: link.busy(),
      });
    }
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
    case "jobs_wait": {
      return ok(await book.jobs.wait(command.args.jobs, command.args.timeout_seconds ?? 15));
    }
    case "undo": {
      const clash = conflict(book, command.args);
      if (clash) {
        return { outcome: clash };
      }
      const project = book.undo.pop();
      const timeline = await link.act("busy", async (live) =>
        project ? await live.restore(project) : await live.undo(),
      );
      return { outcome: edited(book, timeline) };
    }
    case "command_batch": {
      const { args } = command;
      const clash = conflict(book, args);
      if (clash) {
        return { outcome: clash };
      }
      return { outcome: await link.act("busy", async (live) => await batch(live, book, args)) };
    }
    case "export_video": {
      const { start_s, end_s } = command.args;
      const duration = session.timeline?.durationS ?? 0;
      const range =
        start_s === undefined && end_s === undefined
          ? null
          : { startS: start_s ?? 0, endS: end_s ?? duration };
      if (range && range.endS <= range.startS) {
        return { outcome: fail("end_s must be after start_s.") };
      }
      const job_id = book.jobs.start("export", async (progress) => {
        const video = await link.act(
          "exporting",
          async (live) => await link.exportRange(live, range, progress),
        );
        return {
          result: {
            size_bytes: video.size,
            duration_s: range ? range.endS - range.startS : duration,
            ...(await link.deliver(video)),
          },
        };
      });
      return ok({ job_id, status: "running" });
    }
    case "cut_hooks": {
      const brief = command.args.brief ?? session.brief;
      if (!brief.trim()) {
        return { outcome: fail("Give a brief: the product, audience and offer.") };
      }
      if (command.args.brief !== undefined) {
        session.setBrief(brief);
      }
      const job_id = book.jobs.start("hooks", async () => {
        const result = await link.act(
          "busy",
          async (live, signal) => await link.cutHooks(live, signal, brief),
        );
        book.undo = [];
        return { result: hookResult(result) };
      });
      return ok({ job_id, status: "running" });
    }
    case "apply_hook": {
      const clash = conflict(book, command.args);
      if (clash) {
        return { outcome: clash };
      }
      const { id } = command.args;
      const project = link.variant(id);
      if (!project) {
        return { outcome: fail(`There is no opening ${id}. Run cut_hooks first.`) };
      }
      const timeline = await link.act("busy", async (live) => await live.restore(project));
      book.undo = [];
      return { outcome: edited(book, timeline) };
    }
  }
}
