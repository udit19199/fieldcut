import { CHAT_MODELS } from "@/lib/chat-models";
import type { ChatMessage, LlmRequest, LlmResponse, ModelId, ToolCall, ToolSpec } from "@/lib/contract";
import { fetchJson, HttpError } from "./http";

type FunctionTool = {
  type: "function";
  function: { name: string; description: string; parameters: ToolSpec["parameters"] };
};

type ChatCompletionRequest = { model: string; messages: ChatMessage[]; tools?: FunctionTool[] };

type ChatCompletion = {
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
};

const FALLBACK: Record<ModelId, ModelId> = {
  "deepseek-v4.1-flash": "glm-5.3-flash",
  "glm-5.3-flash": "deepseek-v4.1-flash",
};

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
  };
  const reply = await fetchJson<ChatCompletion>(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
      "user-agent": "fieldcut/0.1",
      "x-opencode-session": req.session,
    },
    body: JSON.stringify(body),
  });
  const choice = reply.choices[0];
  if (!choice) throw new HttpError(502, `${model} returned no choice.`);
  const { content, tool_calls, reasoning_content } = choice.message;
  return {
    message: {
      role: "assistant",
      content,
      tool_calls: tool_calls?.length ? tool_calls : undefined,
      reasoning_content,
    },
    model,
    servedBy: reply.model,
  };
}

export async function complete(req: LlmRequest): Promise<LlmResponse> {
  const key = req.userKey ?? String(process.env.OPENCODE_API_KEY);
  return callModel(req, req.model, key).catch((error: Error) => {
    if (!(error instanceof HttpError && (error.status === 429 || error.status >= 500))) throw error;
    return callModel(req, FALLBACK[req.model], key);
  });
}
