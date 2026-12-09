import { agentTools } from "@/lib/agent";
import { CHAT_MODELS } from "@/lib/chat-models";
import type { ChatMessage, LlmRequest, LlmResponse, ModelId, ToolCall, ToolSpec } from "@/lib/contract";
import { toolSpecs } from "@/lib/filmcraft/tools";
import { DESCRIBE } from "@/lib/hooklab";

import { fetchJson, HttpError, UpstreamError } from "./http";

interface FunctionTool {
  type: "function";
  function: { name: string; description: string; parameters: ToolSpec["parameters"] };
}

interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  tools?: FunctionTool[];
  max_tokens: number;
}

interface ChatCompletion {
  id: string;
  object: "chat.completion";
  created: number;
  model: string;
  choices: {
    index: number;
    message: {
      role: "assistant";
      content: string | null;
      tool_calls?: ToolCall[];
      reasoning_content?: string;
    };
    finish_reason: "stop" | "length" | "tool_calls" | "content_filter";
  }[];
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

const AGENT_TURNS = 22;
const MAX_MESSAGES = 2 + AGENT_TURNS * 10;
const MAX_TOKENS = 8192;
const TIMEOUT_MS = 60_000;
const FAILED = "The model did not answer. Try again in a minute.";

const NO_TOOLS = "[]";
const TOOL_SETS = new Set([
  NO_TOOLS,
  ...[agentTools(toolSpecs), agentTools(toolSpecs, DESCRIBE)].map((set) => JSON.stringify(set)),
]);

export function editorRequest({ messages, tools }: LlmRequest): boolean {
  if (!Array.isArray(messages) || messages.length > MAX_MESSAGES || !Array.isArray(tools)) {
    return false;
  }
  const set = JSON.stringify(tools);
  return TOOL_SETS.has(set) && (set !== NO_TOOLS || messages.length === 1);
}

const fallbackOf = (model: ModelId): ModelId =>
  model === "glm-5.3-flash" ? "deepseek-v4.1-flash" : "glm-5.3-flash";

async function callModel(req: LlmRequest, model: ModelId, key: string): Promise<LlmResponse> {
  const base = process.env.OPENCODE_BASE_URL ?? "https://opencode.ai/inference/go/openai/v1";
  const index = CHAT_MODELS.findIndex((entry) => entry.id === model);
  const body: ChatCompletionRequest = {
    model: process.env.MODEL_OVERRIDES?.split(",")[index] ?? model,
    messages: req.messages,
    tools: req.tools.length
      ? req.tools.map(({ name, description, parameters }) => ({
          type: "function",
          function: { name, description, parameters },
        }))
      : undefined,
    max_tokens: MAX_TOKENS,
  };
  const reply = await fetchJson<ChatCompletion>(
    `${base}/chat/completions`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
        "user-agent": "fieldcut/0.1",
        "x-opencode-session": req.session,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
    TIMEOUT_MS,
  );
  const choice = reply.choices?.[0];
  if (!choice?.message) {
    throw new UpstreamError(502, `${model} returned no choice.`);
  }
  const { content, tool_calls, reasoning_content } = choice.message;
  return {
    message: {
      role: "assistant",
      content: content ?? null,
      tool_calls: tool_calls?.length ? tool_calls : undefined,
      reasoning_content,
    },
    model,
    servedBy: String(reply.model ?? model),
  };
}

export async function complete(req: LlmRequest, userKey: string | null = null): Promise<LlmResponse> {
  const key = userKey ?? process.env.OPENCODE_API_KEY;
  if (!key) {
    throw new HttpError(503, "The model service is not configured.");
  }
  if (userKey) {
    return await callModel(req, req.model, key).catch((error: Error) => {
      if (error instanceof HttpError) {
        throw error;
      }
      if (!(error instanceof UpstreamError)) {
        throw new HttpError(502, FAILED);
      }
      if (error.status === 429) {
        throw new HttpError(429, "The model provider is rate limiting. Try again.", {
          "retry-after": "30",
        });
      }
      if (error.status >= 400 && error.status < 500) {
        throw new HttpError(400, "The model provider rejected the request. Check the model and key.");
      }
      throw new HttpError(502, FAILED);
    });
  }
  return await callModel(req, req.model, key)
    .catch(async (error: Error) => {
      if (!(error instanceof UpstreamError && (error.status === 429 || error.status >= 500))) {
        throw error;
      }
      return await callModel(req, fallbackOf(req.model), key);
    })
    .catch((error: Error) => {
      if (error instanceof HttpError) {
        throw error;
      }
      throw new HttpError(502, FAILED);
    });
}
