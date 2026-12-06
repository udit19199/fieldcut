import { type AgentEvent, callModel, frameDataUrl, runAgent } from "./agent";
import type {
  ChatPart,
  Editor,
  Hook,
  HookRankResult,
  HookRequest,
  HookResponse,
  HookVariant,
  HookWriteResult,
  ModelId,
  ToolSpec,
} from "./contract";

export type LabRun = {
  editor: Editor;
  model: ModelId;
  session: string;
  userKey: string;
  brief: string;
  shots: string | null;
  signal: AbortSignal;
  projects: Map<string, Uint8Array>;
  update(variants: HookVariant[]): void;
};

export type LabResult = {
  variants: HookVariant[];
  rankedBy: HookResponse["ranker"] | null;
  rationale: string;
};

const HOOK_SECONDS = 3;
const PREVIEW_SECONDS = 6;

const DESCRIBE: ToolSpec = {
  name: "finish",
  description:
    "Call when the new opening is cut and checked. Describe what the first three seconds now show, as they really are on the timeline.",
  parameters: {
    type: "object",
    properties: {
      summary: { type: "string", description: "One sentence: what you changed." },
      picture: { type: "string", description: "What the viewer sees in seconds 0 to 3." },
      on_screen_text: { type: "string", description: "Text on screen in seconds 0 to 3, or 'none'." },
      speech: { type: "string", description: "Spoken words in seconds 0 to 3, or 'none'." },
      sound: { type: "string", description: "Music or sound in seconds 0 to 3." },
    },
    required: ["summary", "picture", "on_screen_text", "speech", "sound"],
  },
};

async function askHooks(request: HookRequest, signal: AbortSignal): Promise<HookResponse> {
  const response = await fetch("/api/hooks", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  const body = (await response.json()) as HookResponse | { error: string };
  if ("error" in body) throw new Error(body.error);
  return body;
}

export async function describeFootage(
  run: Omit<LabRun, "update" | "brief" | "shots" | "projects">,
): Promise<string> {
  const { durationS } = await run.editor.inspect();
  const count = Math.min(10, Math.max(4, Math.round(durationS / 2)));
  const parts: ChatPart[] = [];
  for (let index = 0; index < count; index++) {
    const seconds = ((index + 0.5) * durationS) / count;
    const url = await frameDataUrl(await run.editor.frame(seconds), 384);
    parts.push({ type: "text", text: `${seconds.toFixed(1)}s:` }, { type: "image_url", image_url: { url } });
  }
  parts.push({
    type: "text",
    text: `These frames come from one ${durationS.toFixed(1)} second video. List its shots, one per line, as "start-end s: what is in the picture". Reply with the list only.`,
  });
  const reply = await callModel(
    {
      model: run.model,
      session: run.session,
      messages: [{ role: "user", content: parts }],
      tools: [],
      userKey: run.userKey || undefined,
    },
    run.signal,
  );
  return reply.message.content ?? "";
}

function hookText(hook: Hook | string): string {
  if (typeof hook === "string") return hook;
  return `Picture: ${hook.picture}. On-screen text: ${hook.on_screen_text}. Speech: ${hook.speech}. Sound: ${hook.sound}.`;
}

export async function runLab(run: LabRun): Promise<LabResult> {
  const base = await run.editor.snapshot();
  try {
    return await cutAndRank(run, base);
  } finally {
    await run.editor.restore(base);
  }
}

async function cutAndRank(run: LabRun, base: Uint8Array): Promise<LabResult> {
  const { editor, signal, projects } = run;
  const shots = run.shots ?? (await describeFootage(run));
  const footage = `Footage that exists (it can only be re-cut, nothing new can be shot, and no voice-over, music or sound can be added, so every idea must work through picture and on-screen text alone):\n${shots}`;

  const written = await askHooks(
    {
      tool: "write_hooks",
      brief: `${run.brief}\n\n${footage}`.slice(0, 8000),
      count: 3,
      language: "english",
    },
    signal,
  );
  const ideas = (written.result as HookWriteResult).hooks?.slice(0, 3);
  if (!ideas?.length)
    throw new Error("No opening ideas came back. Add the product, audience and offer to the brief.");

  const variants: HookVariant[] = ideas.map((idea, index) => ({
    id: `hook-${index + 1}`,
    label: `Opening ${String.fromCharCode(65 + index)}`,
    idea: hookText(idea),
    hook: null,
    status: "cutting",
    rank: null,
    videoUrl: null,
    posterUrl: null,
    steps: [],
  }));
  projects.clear();
  const patch = (index: number, change: Partial<HookVariant>) => {
    variants[index] = { ...(variants[index] as HookVariant), ...change };
    run.update([...variants]);
  };
  run.update([...variants]);

  for (const [index, variant] of variants.entries()) {
    await editor.restore(base);
    const collect = (event: AgentEvent) => {
      if (event.type !== "step") return;
      const steps = (variants[index] as HookVariant).steps.filter((step) => step.id !== event.step.id);
      patch(index, { steps: [...steps, event.step] });
    };
    const outcome = await runAgent({
      editor,
      model: run.model,
      session: `${run.session}-${variant.id}`,
      userKey: run.userKey,
      context: `${footage}\nThe advert brief: ${run.brief}`,
      instruction: `Re-cut this advert so that its first ${HOOK_SECONDS} seconds become this opening: ${variant.idea}\nUse only the footage that exists: move the best-matching shot to the start, trim it, punch in, and add the on-screen text. Keep every other shot after it and keep the total length at or under the original. Then describe the opening you actually made.`,
      maxTurns: 22,
      signal,
      emit: collect,
      finishTool: DESCRIBE,
    });
    const hook = asHook(outcome.finish);
    if (!hook) {
      patch(index, { status: "failed" });
      continue;
    }
    projects.set(variant.id, await editor.snapshot());
    const { durationS } = await editor.inspect();
    const video = await editor.exportMp4({ startS: 0, endS: Math.min(PREVIEW_SECONDS, durationS) }, () => {});
    patch(index, {
      status: "ready",
      hook,
      videoUrl: URL.createObjectURL(video),
      posterUrl: URL.createObjectURL(await editor.frame(1)),
    });
  }

  const ready = variants.filter((variant) => variant.hook);
  if (ready.length < 2) throw new Error("Fewer than two openings could be cut, so there is nothing to rank.");
  const ranked = await askHooks(
    {
      tool: "rank_hooks",
      hooks: ready.map((variant) => variant.hook as Hook),
      context: run.brief.slice(0, 2000),
    },
    signal,
  ).catch((error: unknown) => {
    if (signal.aborted) throw error;
    return error instanceof Error ? error : new Error(String(error));
  });
  if (ranked instanceof Error) {
    return { variants: [...variants], rankedBy: null, rationale: `Ranking failed: ${ranked.message}` };
  }
  const result = ranked.result as HookRankResult;
  const order = [...result.leaderboard].sort((a, b) => b.wins - b.losses - (a.wins - a.losses));
  for (const [place, standing] of order.entries()) {
    const winner = ready[standing.index - 1];
    if (!winner) continue;
    const { wins, ties, losses, inconclusive } = standing;
    patch(variants.indexOf(winner), {
      status: "ranked",
      rank: place + 1,
      standing: { wins, ties, losses, inconclusive },
    });
  }
  const rationale = result.comparisons
    .filter((comparison) => comparison.winner !== "inconclusive")
    .map(({ a, b, reasoning }) =>
      reasoning.replace(/\b[Hh]ooks? #?([AB]|\d)\b/g, (text, ref: string) => {
        const index = ref === "A" ? a : ref === "B" ? b : Number(ref);
        return ready[index - 1]?.label ?? text;
      }),
    )
    .join(" ");
  return { variants: [...variants], rankedBy: ranked.ranker, rationale };
}

function asHook(finish: Record<string, unknown> | null): Hook | null {
  if (!finish) return null;
  const text = (value: unknown) => (typeof value === "string" && value ? value : "none");
  return {
    picture: text(finish.picture ?? finish.summary),
    on_screen_text: text(finish.on_screen_text),
    speech: text(finish.speech),
    sound: text(finish.sound),
  };
}
