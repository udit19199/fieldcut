import type {
  ChatMessage,
  ChatPart,
  FalSubmitRequest,
  GenInput,
  GenModel,
  Hook,
  HookRequest,
  JsonObject,
  JsonValue,
  LlmRequest,
  RegenerateRequest,
  ToolCall,
  ToolSpec,
} from "@/lib/contract";
import { isObject } from "@/lib/filmcraft/args";
import type { RelayOutcome } from "@/lib/mcp-tools";
import { MODELS } from "@/lib/models";

import { HttpError } from "./http";

const fail = (message: string): never => {
  throw new HttpError(400, message);
};

const object = (value: unknown, name: string): JsonObject => {
  if (!isObject(value as JsonValue)) {
    fail(`${name} must be an object.`);
  }
  return value as JsonObject;
};

const exact = (value: JsonObject, allowed: readonly string[], name: string): void => {
  const stray = Object.keys(value).find((key) => !allowed.includes(key));
  if (stray) {
    fail(`${name}.${stray} is not allowed.`);
  }
};

const string = (value: unknown, name: string, min = 1, max = 4000): string => {
  if (typeof value !== "string" || value.length < min || value.length > max) {
    fail(`${name} must be a string of ${min} to ${max} characters.`);
  }
  return value as string;
};

const optionalString = (value: unknown, name: string, min = 1, max = 4000): string | undefined =>
  value === undefined ? undefined : string(value, name, min, max);

const integer = (value: unknown, name: string, min: number, max: number): number => {
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) {
    fail(`${name} must be a whole number from ${min} to ${max}.`);
  }
  return value as number;
};

const number = (value: unknown, name: string): number => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(`${name} must be a number.`);
  }
  return value as number;
};

const choice = <T extends string>(value: unknown, name: string, options: readonly T[]): T => {
  if (typeof value !== "string" || !options.includes(value as T)) {
    fail(`${name} must be one of ${options.join(", ")}.`);
  }
  return value as T;
};

const array = (value: unknown, name: string, min: number, max: number): unknown[] => {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    fail(`${name} must be an array of ${min} to ${max} items.`);
  }
  return value as unknown[];
};

const imageUrl = (value: unknown, name: string): string => {
  const url = string(value, name, 1, 3_500_000);
  if (!url.startsWith("data:image/") && !url.startsWith("https://")) {
    fail(`${name} must be an https URL or an image data URL.`);
  }
  return url;
};

const chatPart = (value: unknown, path: string): ChatPart => {
  const part = object(value, path);
  exact(part, ["type", "text", "image_url"], path);
  if (part.type === "text") {
    return { type: "text", text: string(part.text, `${path}.text`, 1, 32_000) };
  }
  if (part.type === "image_url") {
    const image = object(part.image_url, `${path}.image_url`);
    exact(image, ["url"], `${path}.image_url`);
    return { type: "image_url", image_url: { url: imageUrl(image.url, `${path}.image_url.url`) } };
  }
  return fail(`${path}.type must be text or image_url.`);
};

const toolCall = (value: unknown, path: string): ToolCall => {
  const call = object(value, path);
  exact(call, ["id", "type", "function"], path);
  const fn = object(call.function, `${path}.function`);
  exact(fn, ["name", "arguments"], `${path}.function`);
  if (call.type !== "function") {
    fail(`${path}.type must be function.`);
  }
  return {
    id: string(call.id, `${path}.id`, 1, 128),
    type: "function",
    function: {
      name: string(fn.name, `${path}.function.name`, 1, 128),
      arguments: string(fn.arguments, `${path}.function.arguments`, 0, 100_000),
    },
  };
};

const chatMessage = (value: unknown, path: string): ChatMessage => {
  const message = object(value, path);
  const role = choice(message.role, `${path}.role`, ["system", "user", "assistant", "tool"] as const);
  if (role === "system") {
    exact(message, ["role", "content"], path);
    return { role, content: string(message.content, `${path}.content`) };
  }
  if (role === "user") {
    exact(message, ["role", "content"], path);
    if (typeof message.content === "string") {
      return { role, content: string(message.content, `${path}.content`, 1, 200_000) };
    }
    return {
      role,
      content: array(message.content, `${path}.content`, 1, 40).map((part, index) =>
        chatPart(part, `${path}.content[${index}]`),
      ),
    };
  }
  if (role === "assistant") {
    exact(message, ["role", "content", "tool_calls", "reasoning_content"], path);
    const content = message.content;
    if (content !== null && (typeof content !== "string" || content.length > 200_000)) {
      fail(`${path}.content must be a string of up to 200000 characters or null.`);
    }
    const calls =
      message.tool_calls === undefined
        ? undefined
        : array(message.tool_calls, `${path}.tool_calls`, 1, 32).map((call, index) =>
            toolCall(call, `${path}.tool_calls[${index}]`),
          );
    return {
      role,
      content: content as string | null,
      tool_calls: calls,
      reasoning_content: optionalString(message.reasoning_content, `${path}.reasoning_content`, 0, 200_000),
    };
  }
  exact(message, ["role", "tool_call_id", "content"], path);
  return {
    role,
    tool_call_id: string(message.tool_call_id, `${path}.tool_call_id`, 1, 128),
    content: string(message.content, `${path}.content`, 0, 200_000),
  };
};

export const checkLlmRequest = (value: unknown): LlmRequest => {
  const body = object(value, "body");
  exact(body, ["model", "session", "messages", "tools", "userKey"], "body");
  const session = string(body.session, "body.session", 1, 80);
  if (!/^[A-Za-z0-9_-]+$/.test(session)) {
    fail("body.session may contain only letters, numbers, underscores and hyphens.");
  }
  const userKey = optionalString(body.userKey, "body.userKey", 1, 512);
  if (userKey && [...userKey].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) {
    fail("body.userKey contains a control character.");
  }
  return {
    model: string(body.model, "body.model", 1, 128),
    session,
    messages: array(body.messages, "body.messages", 1, 222).map((message, index) =>
      chatMessage(message, `body.messages[${index}]`),
    ),
    tools: array(body.tools, "body.tools", 0, 64) as ToolSpec[],
    userKey,
  };
};

export function checkGenInput(model: GenModel, value: unknown): GenInput {
  const input = object(value, "body.input");
  exact(input, ["prompt", "durationS", "aspect", "resolution", "imageUrl"], "body.input");
  const durationS = integer(input.durationS, "body.input.durationS", 0, 60);
  if (model.kind !== "text-to-image" && !model.durations.includes(durationS)) {
    fail(`body.input.durationS must be one of ${model.durations.join(", ")} for ${model.id}.`);
  }
  const aspect = choice(input.aspect, "body.input.aspect", model.aspects);
  const resolution = choice(input.resolution, "body.input.resolution", model.resolutions);
  const url = input.imageUrl === undefined ? undefined : imageUrl(input.imageUrl, "body.input.imageUrl");
  if (model.kind === "image-to-video" && !url) {
    fail("body.input.imageUrl is required for an image-to-video model.");
  }
  return {
    prompt: string(input.prompt, "body.input.prompt", 1, 8000),
    durationS,
    aspect,
    resolution,
    imageUrl: url,
  };
}

export const findModel = (modelId: string): GenModel => {
  const model = MODELS.find((entry) => entry.id === modelId);
  if (!model) {
    return fail("body.modelId is not a known model.");
  }
  return model;
};

export const checkFalSubmit = (value: unknown): FalSubmitRequest => {
  const body = object(value, "body");
  exact(body, ["modelId", "input", "variations"], "body");
  const modelId = string(body.modelId, "body.modelId", 1, 64);
  const model = findModel(modelId);
  const variations =
    body.variations === undefined ? undefined : integer(body.variations, "body.variations", 1, 4);
  return { modelId: model.id, input: checkGenInput(model, body.input), variations };
};

export const checkRegenerate = (value: unknown): RegenerateRequest => {
  const body = object(value, "body");
  exact(
    body,
    ["originalPrompt", "editSummary", "referenceImage", "durationS", "aspect", "resolution"],
    "body",
  );
  const originalPrompt = string(body.originalPrompt, "body.originalPrompt", 1, 4000);
  const editSummary = string(body.editSummary, "body.editSummary", 1, 4000);
  if (originalPrompt.length + editSummary.length + 1 > 8000) {
    fail("body.originalPrompt and body.editSummary together must be at most 7999 characters.");
  }
  return {
    originalPrompt,
    editSummary,
    referenceImage: imageUrl(body.referenceImage, "body.referenceImage"),
    durationS: number(body.durationS, "body.durationS"),
    aspect: string(body.aspect, "body.aspect", 1, 32),
    resolution: string(body.resolution, "body.resolution", 1, 32),
  };
};

const hook = (value: unknown, path: string): Hook => {
  const found = object(value, path);
  exact(found, ["picture", "on_screen_text", "speech", "sound"], path);
  return {
    picture: string(found.picture, `${path}.picture`, 1, 2000),
    on_screen_text: string(found.on_screen_text, `${path}.on_screen_text`, 1, 2000),
    speech: string(found.speech, `${path}.speech`, 1, 2000),
    sound: string(found.sound, `${path}.sound`, 1, 2000),
  };
};

export const checkHookRequest = (value: unknown): HookRequest => {
  const body = object(value, "body");
  const tool = string(body.tool, "body.tool", 1, 32);
  if (tool === "write_hooks") {
    exact(body, ["tool", "brief", "count", "language"], "body");
    return {
      tool,
      brief: string(body.brief, "body.brief", 1, 8000),
      count: integer(body.count, "body.count", 1, 3) as 1 | 2 | 3,
      language: choice(body.language, "body.language", ["english", "hinglish", "hindi"] as const),
    };
  }
  if (tool === "rank_hooks") {
    exact(body, ["tool", "hooks", "context"], "body");
    return {
      tool,
      hooks: array(body.hooks, "body.hooks", 2, 20).map((entry, index) =>
        hook(entry, `body.hooks[${index}]`),
      ),
      context: optionalString(body.context, "body.context", 0, 2000),
    };
  }
  if (tool === "rank_openings") {
    exact(body, ["tool", "openings", "context"], "body");
    return {
      tool,
      openings: array(body.openings, "body.openings", 2, 20).map((entry, index) => {
        const path = `body.openings[${index}]`;
        const found = object(entry, path);
        exact(found, ["id", "hook"], path);
        return { id: string(found.id, `${path}.id`, 1, 64), hook: hook(found.hook, `${path}.hook`) };
      }),
      context: optionalString(body.context, "body.context", 0, 2000),
    };
  }
  return fail("body.tool must be write_hooks, rank_hooks or rank_openings.");
};

const relayOutcome = (value: unknown): RelayOutcome => {
  const outcome = object(value, "body.outcome");
  if (outcome.ok === true) {
    exact(outcome, ["ok", "result", "image"], "body.outcome");
    const image = outcome.image === undefined ? undefined : object(outcome.image, "body.outcome.image");
    if (image) {
      exact(image, ["data", "mimeType"], "body.outcome.image");
      const mimeType = string(image.mimeType, "body.outcome.image.mimeType", 1, 100);
      if (!mimeType.startsWith("image/")) {
        fail("body.outcome.image.mimeType must be an image type.");
      }
      return {
        ok: true,
        result: object(outcome.result, "body.outcome.result"),
        image: { data: string(image.data, "body.outcome.image.data", 1, 4_000_000), mimeType },
      };
    }
    return { ok: true, result: object(outcome.result, "body.outcome.result") };
  }
  if (outcome.ok === false) {
    exact(outcome, ["ok", "error"], "body.outcome");
    return { ok: false, error: string(outcome.error, "body.outcome.error", 1, 2000) };
  }
  return fail("body.outcome.ok must be true or false.");
};

export const checkRelayResult = (value: unknown): { id: string; outcome: RelayOutcome } => {
  const body = object(value, "body");
  exact(body, ["id", "outcome"], "body");
  return { id: string(body.id, "body.id", 1, 64), outcome: relayOutcome(body.outcome) };
};
