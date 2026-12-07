import type { ModelId } from "./contract";

export const DEFAULT_CHAT_MODEL: ModelId = "deepseek-v4.1-flash";

export const CHAT_MODELS: { id: ModelId; label: string }[] = [
  { id: "deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash" },
  { id: "glm-5.3-flash", label: "GLM 5.3 Flash" },
];
