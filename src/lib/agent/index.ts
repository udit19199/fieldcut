import type {
  AgentStep,
  ChatMessage,
  ChatPart,
  Editor,
  JsonValue,
  LlmRequest,
  LlmResponse,
  ModelId,
  TimelineState,
  ToolSpec,
} from "../contract";
import { checked, isObject } from "../filmcraft/args";

export type AgentEvent =
  | { type: "plan"; items: string[] }
  | { type: "step"; step: AgentStep }
  | { type: "say"; text: string; model: ModelId; servedBy: string };

export interface Finish {
  summary: string;
}

export interface AgentRun {
  editor: Editor;
  instruction: string;
  model: ModelId;
  session: string;
  userKey: string;
  context: string;
  maxTurns: number;
  signal: AbortSignal;
  emit(event: AgentEvent): void;
  finishTool?: ToolSpec;
}

export interface AgentOutcome<F extends Finish> {
  summary: string;
  finish: F | null;
  turns: number;
}

const PLAN: ToolSpec = {
  name: "set_plan",
  description: "State the edit plan as short steps before the first edit. Call once, first.",
  parameters: {
    type: "object",
    properties: { steps: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 6 } },
    required: ["steps"],
  },
};

const LOOK: ToolSpec = {
  name: "check_frame",
  description:
    "Render the edited video at a time in seconds and look at the picture. Use it after any edit that changes the picture, to confirm the result.",
  parameters: {
    type: "object",
    properties: { seconds: { type: "number", minimum: 0 } },
    required: ["seconds"],
  },
};

const FINISH: ToolSpec = {
  name: "finish",
  description: "Call when the edit is done and checked. Say in one sentence what changed.",
  parameters: { type: "object", properties: { summary: { type: "string" } }, required: ["summary"] },
};

const SYSTEM = `You edit video by calling tools that drive FilmCraft, a real non-linear video editor. The user sees every call.
Rules:
- All times are seconds on the timeline. Read the timeline state you are given before you act; clip ids change after a split, so use the ids in the latest tool result.
- Call set_plan first, then make the edits one tool call at a time.
- When a tool returns an error, read it, correct the arguments and try a different call. Never repeat a failing call unchanged.
- After edits that change the picture (text, zoom, grade, aspect, reorder), call check_frame at a time inside the change and judge the picture. Fix what is wrong.
- Work fast: put several tool calls in one reply when the later ones do not need ids or results from the earlier ones (for example a grade, a title and a frame check together).
- Do only what was asked. When it is done, call finish.`;

export async function fetchApi<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (response.ok) {
    return await response.json();
  }
  if (!response.headers.get("content-type")?.includes("json")) {
    throw new Error((await response.text()) || response.statusText);
  }
  const { error }: { error: string } = await response.json();
  throw new Error(error);
}

export const postApi = async <T>(path: string, body: object, init: RequestInit = {}): Promise<T> =>
  await fetchApi<T>(path, {
    ...init,
    method: "POST",
    headers: { ...init.headers, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

export const callModel = async (request: LlmRequest, signal: AbortSignal): Promise<LlmResponse> =>
  await postApi<LlmResponse>("/api/llm", request, { signal });

export async function frameDataUrl(blob: Blob, maxWidth: number): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 });
  const bytes = new Uint8Array(await jpeg.arrayBuffer());
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `data:image/jpeg;base64,${btoa(binary)}`;
}

export function describeTimeline(state: TimelineState): string {
  const clips = state.video
    .map(
      (clip) =>
        `#${clip.id} ${clip.track} ${clip.startS.toFixed(2)}-${clip.endS.toFixed(2)}s speed ${clip.speed}`,
    )
    .join("; ");
  const titles = state.titles
    .map((title) => `#${title.id} "${title.text}" ${title.startS.toFixed(2)}-${title.endS.toFixed(2)}s`)
    .join("; ");
  return `Timeline ${state.durationS.toFixed(2)}s, ${state.width}x${state.height}, ${state.fps} fps. Video clips: ${clips || "none"}. Titles: ${titles || "none"}.`;
}

function parseArgs(text: string): JsonValue | undefined {
  try {
    return JSON.parse(text || "{}", (_key, value: JsonValue) => (value === null ? undefined : value));
  } catch {
    return undefined;
  }
}

export const agentTools = (editorTools: ToolSpec[], finishTool = FINISH): ToolSpec[] => [
  PLAN,
  ...editorTools,
  LOOK,
  finishTool,
];

export async function runAgent<F extends Finish = Finish>(run: AgentRun): Promise<AgentOutcome<F>> {
  const { editor, emit, signal } = run;
  const finishTool = run.finishTool ?? FINISH;
  const tools = agentTools(editor.tools, finishTool);
  const messages: ChatMessage[] = [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `${run.context}\n${describeTimeline(await editor.inspect())}\n\nInstruction: ${run.instruction}`,
    },
  ];
  let stepCount = 0;
  let nudged = false;

  for (let turn = 1; turn <= run.maxTurns; turn++) {
    const reply = await callModel(
      { model: run.model, session: run.session, messages, tools, userKey: run.userKey || undefined },
      signal,
    );
    messages.push({ ...reply.message, content: reply.message.content ?? "" });
    const calls = reply.message.tool_calls ?? [];
    if (calls.length === 0) {
      const text = reply.message.content ?? "";
      if (text) {
        emit({ type: "say", text, model: reply.model, servedBy: reply.servedBy });
      }
      if (nudged || stepCount === 0) {
        return { summary: text, finish: null, turns: turn };
      }
      nudged = true;
      messages.push({
        role: "user",
        content: "Continue with tool calls, or call finish if the edit is done.",
      });
      continue;
    }

    const looks: ChatPart[] = [];
    for (const call of calls) {
      signal.throwIfAborted();
      const { name } = call.function;
      const args = parseArgs(call.function.arguments);
      if (!isObject(args)) {
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: "ERROR: the arguments were not a JSON object. Send the call again with valid JSON.",
        });
        continue;
      }

      if (name === PLAN.name) {
        const plan = checked<{ steps: string[] }>(PLAN.parameters, args);
        if (plan.ok) {
          emit({ type: "plan", items: plan.args.steps });
        }
        const content = plan.ok ? "Plan noted." : `ERROR: ${plan.error}`;
        messages.push({ role: "tool", tool_call_id: call.id, content });
        continue;
      }
      if (name === finishTool.name) {
        const finish = checked<F>(finishTool.parameters, args);
        if (!finish.ok) {
          messages.push({ role: "tool", tool_call_id: call.id, content: `ERROR: ${finish.error}` });
          continue;
        }
        const { summary } = finish.args;
        emit({ type: "say", text: summary, model: reply.model, servedBy: reply.servedBy });
        return { summary, finish: finish.args, turns: turn };
      }

      const step: AgentStep = {
        id: `${Date.now()}-${stepCount++}`,
        tool: name,
        args,
        status: "running",
        model: reply.model,
        servedBy: reply.servedBy,
      };
      emit({ type: "step", step });
      const started = performance.now();

      if (name === LOOK.name) {
        const look = checked<{ seconds: number }>(LOOK.parameters, args);
        const seconds = look.ok ? look.args.seconds : 0;
        const url = look.ok
          ? await editor
              .frame(seconds)
              .then(async (blob) => await frameDataUrl(blob, 640))
              .catch((error: Error) => error)
          : new Error(look.error);
        if (url instanceof Error) {
          messages.push({ role: "tool", tool_call_id: call.id, content: `ERROR: ${url.message}` });
          emit({
            type: "step",
            step: {
              ...step,
              status: "error",
              ms: Math.round(performance.now() - started),
              result: url.message,
            },
          });
          continue;
        }
        looks.push(
          { type: "text", text: `Frame at ${seconds}s:` },
          { type: "image_url", image_url: { url } },
        );
        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: "The frame follows in the next message.",
        });
        emit({
          type: "step",
          step: {
            ...step,
            status: "ok",
            ms: Math.round(performance.now() - started),
            frameUrl: url,
            result: "frame rendered",
          },
        });
        continue;
      }

      const outcome = await editor.run(name, args);
      const text = outcome.ok
        ? `${JSON.stringify(outcome.result)}\n${describeTimeline(await editor.inspect())}`
        : `ERROR: ${outcome.error}`;
      messages.push({ role: "tool", tool_call_id: call.id, content: text });
      emit({
        type: "step",
        step: {
          ...step,
          status: outcome.ok ? "ok" : "error",
          ms: Math.round(performance.now() - started),
          result: outcome.ok ? JSON.stringify(outcome.result) : outcome.error,
        },
      });
    }
    if (looks.length > 0) {
      messages.push({ role: "user", content: looks });
    }
  }

  return { summary: "Stopped at the step limit.", finish: null, turns: run.maxTurns };
}
