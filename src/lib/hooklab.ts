import type { AgentEvent } from "./agent";
import { callModel, frameDataUrl, postApi, runAgent } from "./agent";
import type {
  ChatPart,
  Editor,
  Hook,
  HookRequest,
  HookResponse,
  HookTool,
  HookVariant,
  ModelId,
  ToolSpec,
} from "./contract";

export interface LabRun {
  editor: Editor;
  model: ModelId;
  session: string;
  userKey: string;
  brief: string;
  shots: string | null;
  signal: AbortSignal;
  projects: Map<string, Uint8Array>;
  update(variants: HookVariant[]): void;
}

export interface LabResult {
  variants: HookVariant[];
  rankedBy: HookResponse["ranker"] | null;
  rationale: string;
}

const HOOK_SECONDS = 3;
const PREVIEW_SECONDS = 6;

type Describe = Hook & { summary: string };

export const DESCRIBE: ToolSpec = {
  name: "finish",
  description:
    "Call when the new opening is cut and checked. Describe what the first three seconds now show, as they really are on the timeline.",
  parameters: {
    type: "object",
    properties: {
      summary: { type: "string", minLength: 1, description: "One sentence: what you changed." },
      picture: { type: "string", minLength: 1, description: "What the viewer sees in seconds 0 to 3." },
      on_screen_text: {
        type: "string",
        minLength: 1,
        description: "Text on screen in seconds 0 to 3, or 'none'.",
      },
      speech: { type: "string", minLength: 1, description: "Spoken words in seconds 0 to 3, or 'none'." },
      sound: { type: "string", minLength: 1, description: "Music or sound in seconds 0 to 3." },
    },
    required: ["summary", "picture", "on_screen_text", "speech", "sound"],
  },
};

const askHooks = async <Tool extends HookTool>(
  request: Extract<HookRequest, { tool: Tool }>,
  signal: AbortSignal,
): Promise<HookResponse<Tool>> => await postApi<HookResponse<Tool>>("/api/hooks", request, { signal });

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

function hookText(hook: Hook): string {
  return `Picture: ${hook.picture}. On-screen text: ${hook.on_screen_text}. Speech: ${hook.speech}. Sound: ${hook.sound}.`;
}

export async function runLab(run: LabRun): Promise<LabResult> {
  const base = await run.editor.snapshot();
  return await cutAndRank(run, base).finally(async () => await run.editor.restore(base));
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
  const ideas = written.result.status === "drafted" ? written.result.hooks.slice(0, 3) : [];
  if (!ideas.length) {
    throw new Error("No opening ideas came back. Add the product, audience and offer to the brief.");
  }

  let variants: HookVariant[] = ideas.map((idea, index) => ({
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
  const patch = (id: string, change: (variant: HookVariant) => Partial<HookVariant>) => {
    variants = variants.map((variant) => (variant.id === id ? { ...variant, ...change(variant) } : variant));
    run.update(variants);
  };
  run.update(variants);

  let failure = "";
  for (const variant of variants) {
    await editor.restore(base);
    const collect = (event: AgentEvent) => {
      if (event.type !== "step") {
        return;
      }
      patch(variant.id, ({ steps }) => ({
        steps: [...steps.filter((step) => step.id !== event.step.id), event.step],
      }));
    };
    const outcome = await runAgent<Describe>({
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
    }).catch((error: Error) => {
      if (signal.aborted) {
        throw error;
      }
      failure = error.message;
      return null;
    });
    if (!outcome?.finish) {
      patch(variant.id, () => ({ status: "failed" }));
      continue;
    }
    const { picture, on_screen_text, speech, sound } = outcome.finish;
    projects.set(variant.id, await editor.snapshot());
    const { durationS } = await editor.inspect();
    const video = await editor.exportMp4({ startS: 0, endS: Math.min(PREVIEW_SECONDS, durationS) }, () => {});
    const posterUrl = URL.createObjectURL(await editor.frame(1));
    patch(variant.id, () => ({
      status: "ready",
      hook: { picture, on_screen_text, speech, sound },
      videoUrl: URL.createObjectURL(video),
      posterUrl,
    }));
  }

  const ready = variants.flatMap(({ id, label, hook }) => (hook ? [{ id, label, hook }] : []));
  if (ready.length < 2) {
    throw new Error(`Fewer than two openings could be cut, so there is nothing to rank. ${failure}`.trim());
  }
  const ranked = await askHooks(
    { tool: "rank_hooks", hooks: ready.map(({ hook }) => hook), context: run.brief.slice(0, 2000) },
    signal,
  ).catch((error: Error) => {
    if (signal.aborted) {
      throw error;
    }
    return error;
  });
  if (ranked instanceof Error) {
    return { variants, rankedBy: null, rationale: `Ranking failed: ${ranked.message}` };
  }
  const { result } = ranked;
  const order = [...result.leaderboard].sort((a, b) => b.wins - b.losses - (a.wins - a.losses));
  for (const [place, standing] of order.entries()) {
    const winner = ready[standing.index - 1];
    if (!winner) {
      continue;
    }
    const { wins, ties, losses, inconclusive } = standing;
    patch(winner.id, () => ({
      status: "ranked",
      rank: place + 1,
      standing: { wins, ties, losses, inconclusive },
    }));
  }
  const rationale = result.comparisons
    .filter((comparison) => comparison.winner !== "inconclusive")
    .map(({ a, b, reasoning }) =>
      reasoning.replaceAll(/\b[Hh]ooks? #?([AB]|\d)\b/g, (text, ref: string) => {
        const index = ref === "A" ? a : ref === "B" ? b : Number(ref);
        return ready[index - 1]?.label ?? text;
      }),
    )
    .join(" ");
  return { variants, rankedBy: ranked.ranker, rationale };
}
