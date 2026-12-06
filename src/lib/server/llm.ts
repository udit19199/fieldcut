import { CHAT_MODELS } from "@/lib/chat-models";
import type { LlmRequest, LlmResponse, ModelId, ToolCall } from "@/lib/contract";
import { fetchJson, HttpError } from "./http";

type Reply = {
  model?: string;
  choices: { message: { content: string | null; tool_calls?: ToolCall[]; reasoning_content?: string } }[];
};

async function callModel(req: LlmRequest, model: ModelId, key: string): Promise<LlmResponse> {
  const base = process.env.OPENCODE_BASE_URL ?? "https://opencode.ai/inference/go/openai/v1";
  const index = CHAT_MODELS.findIndex((entry) => entry.id === model);
  const reply = await fetchJson<Reply>(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
      "user-agent": "fieldcut/0.1",
      "x-opencode-session": req.session,
    },
    body: JSON.stringify({
      model: process.env.MODEL_OVERRIDES?.split(",")[index] ?? model,
      messages: req.messages,
      tools: req.tools.length
        ? req.tools.map(({ name, description, parameters }) => ({
            type: "function",
            function: { name, description, parameters },
          }))
        : undefined,
    }),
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
    servedBy: reply.model ?? model,
  };
}

export async function complete(req: LlmRequest): Promise<LlmResponse> {
  const key = req.userKey ?? String(process.env.OPENCODE_API_KEY);
  try {
    return await callModel(req, req.model, key);
  } catch (error) {
    if (!(error instanceof HttpError && (error.status === 429 || error.status >= 500))) throw error;
    const other = CHAT_MODELS.find((entry) => entry.id !== req.model) as (typeof CHAT_MODELS)[number];
    return callModel(req, other.id, key);
  }
}
