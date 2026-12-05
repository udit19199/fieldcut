import { CHAT_MODELS } from "@/lib/chat-models";
import type { LlmRequest, LlmResponse, ModelId, ToolCall } from "@/lib/contract";
import { env } from "./env";
import { HttpError, postJson } from "./http";

type Reply = {
  model?: string;
  choices: { message: { content: string | null; tool_calls?: ToolCall[]; reasoning_content?: string } }[];
};

async function callModel(req: LlmRequest, model: ModelId, key: string): Promise<LlmResponse> {
  const base = env("OPENCODE_BASE_URL") ?? "https://opencode.ai/inference/go/openai/v1";
  const reply = await postJson<Reply>(
    `${base}/chat/completions`,
    { authorization: `Bearer ${key}`, "user-agent": "fieldcut/0.1", "x-opencode-session": req.session },
    {
      model:
        env("MODEL_OVERRIDES")?.split(",")[CHAT_MODELS.findIndex((entry) => entry.id === model)] ?? model,
      messages: req.messages,
      ...(req.tools.length
        ? {
            tools: req.tools.map((tool) => ({
              type: "function",
              function: { name: tool.name, description: tool.description, parameters: tool.parameters },
            })),
          }
        : {}),
    },
  );
  const message = reply.choices[0]?.message;
  if (!message) throw new HttpError(502, `${model} returned no choice`);
  return {
    message: {
      role: "assistant",
      content: message.content,
      ...(message.tool_calls?.length ? { tool_calls: message.tool_calls } : {}),
      ...(message.reasoning_content ? { reasoning_content: message.reasoning_content } : {}),
    },
    model,
    servedBy: reply.model ?? model,
  };
}

export async function complete(req: LlmRequest): Promise<LlmResponse> {
  const key = req.userKey ?? env("OPENCODE_API_KEY");
  if (!key)
    throw new HttpError(503, "OPENCODE_API_KEY is not set on the server. Paste your own OpenCode Go key.");
  try {
    return await callModel(req, req.model, key);
  } catch (error) {
    const other = CHAT_MODELS.find((model) => model.id !== req.model);
    if (!(error instanceof HttpError && (error.status === 429 || error.status >= 500)) || !other) throw error;
    return callModel(req, other.id, key);
  }
}
