export type ClipSource = "upload" | "generated" | "sample";

export type Clip = {
  id: string;
  name: string;
  blob: Blob;
  durationS: number;
  width: number;
  height: number;
  source: ClipSource;
  prompt?: string;
  model?: string;
  posterUrl?: string;
  createdAt: number;
};

export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;

export type JsonObject = { [key: string]: JsonValue | undefined };

export type JsonSchema = {
  type?: "object" | "array" | "string" | "number" | "integer" | "boolean";
  description?: string;
  enum?: string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean;
  items?: JsonSchema;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  minLength?: number;
  maxLength?: number;
};

export type ObjectSchema = JsonSchema & { type: "object"; properties: Record<string, JsonSchema> };

export type ToolSpec<Name extends string = string> = {
  name: Name;
  description: string;
  parameters: ObjectSchema;
};

export type ToolResult = { ok: true; result: TimelineState } | { ok: false; error: string };

export type TimelineClip = {
  id: number;
  track: string;
  name: string;
  startS: number;
  endS: number;
  sourceInS: number;
  speed: number;
};

export const GRADE_PARAMS = ["exposure", "contrast", "saturation", "temperature", "tint"] as const;

export type Grade = Partial<Record<(typeof GRADE_PARAMS)[number], number>>;

export type ClipEffects = {
  clip: number;
  zoomPercent?: number;
  zoomAnimated?: boolean;
  opacityAnimated?: boolean;
  gainDb?: number;
  levelAnimated?: boolean;
  grade?: Grade;
};

export type TimelineTransition = {
  track: string;
  kind: string;
  startS: number;
  durationS: number;
  fromClip: number | null;
  toClip: number | null;
};

export type TimelineState = {
  durationS: number;
  fps: number;
  width: number;
  height: number;
  video: TimelineClip[];
  audio: TimelineClip[];
  titles: { id: number; text: string; startS: number; endS: number }[];
  effects?: ClipEffects[];
  transitions?: TimelineTransition[];
};

export type Story = {
  name: string;
  width: number;
  height: number;
  shots: { media: Blob; seconds: number; caption: string }[];
  voice: Blob;
};

export interface Editor {
  tools: ToolSpec[];
  load(clip: Clip): Promise<TimelineState>;
  loadStory(story: Story): Promise<TimelineState>;
  inspect(): Promise<TimelineState>;
  run(name: string, args: JsonObject): Promise<ToolResult>;
  frame(seconds: number): Promise<Blob>;
  exportMp4(
    range: { startS: number; endS: number } | null,
    onProgress: (done: number) => void,
  ): Promise<Blob>;
  snapshot(): Promise<Uint8Array>;
  restore(project: Uint8Array): Promise<TimelineState>;
  undo(): Promise<TimelineState>;
}

export type ModelId = "deepseek-v4.1-flash" | "glm-5.3-flash" | (string & {});

export type ChatMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string | ChatPart[] }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[]; reasoning_content?: string }
  | { role: "tool"; tool_call_id: string; content: string };

export type ChatPart = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

export type LlmRequest = {
  model: ModelId;
  session: string;
  messages: ChatMessage[];
  tools: ToolSpec[];
  userKey?: string;
};

export type LlmResponse = {
  message: Extract<ChatMessage, { role: "assistant" }>;
  model: ModelId;
  servedBy: string;
};

export type Hook = { picture: string; on_screen_text: string; speech: string; sound: string };

export type VariationOpening = { id: string; hook: Hook };

export type HookRequest =
  | { tool: "write_hooks"; brief: string; count: 1 | 2 | 3; language: "english" | "hinglish" | "hindi" }
  | { tool: "rank_hooks"; hooks: Hook[]; context?: string }
  | { tool: "rank_openings"; openings: VariationOpening[]; context?: string };

export type HookTool = HookRequest["tool"];

export type HookComparison = {
  a: number;
  b: number;
  winner: "A" | "B" | "tie" | "inconclusive";
  reasoning: string;
};

export type HookStanding = {
  index: number;
  wins: number;
  ties: number;
  losses: number;
  inconclusive: number;
};

export type HookRankResult = { leaderboard: HookStanding[]; comparisons: HookComparison[] };

export type OpeningStanding = {
  id: string;
  wins: number;
  ties: number;
  losses: number;
  inconclusive: number;
};

export type OpeningComparison = {
  a: string;
  b: string;
  winner: "A" | "B" | "tie" | "inconclusive";
  reasoning: string;
};

export type OpeningRankResult = { leaderboard: OpeningStanding[]; comparisons: OpeningComparison[] };

export type HookWriteResult =
  | { status: "drafted"; creative_direction: string; hooks: Hook[] }
  | { status: "needs_context"; questions: string[] };

export type HookResults = {
  write_hooks: HookWriteResult;
  rank_hooks: HookRankResult;
  rank_openings: OpeningRankResult;
};

export type HookResponse<Tool extends HookTool = HookTool> = {
  ranker: "attentiongrab" | "open-model";
  result: HookResults[Tool];
};

export type ModelKind = "text-to-video" | "image-to-video" | "text-to-image";

export type GenInput = {
  prompt: string;
  durationS: number;
  aspect: string;
  resolution: string;
  imageUrl?: string;
};

export type GenModel = {
  id: string;
  label: string;
  kind: ModelKind;
  endpoint: string;
  durations: number[];
  aspects: string[];
  resolutions: string[];
  pricePerSecond?: number;
  pricePerImage?: number;
};

export type FalSubmitRequest = { modelId: string; input: GenInput; variations?: number };

export type FalSubmitResponse = { requestId: string; requestIds?: string[]; failed?: number };

export type RegenerateRequest = {
  originalPrompt: string;
  editSummary: string;
  referenceImage: string;
  durationS: number;
  aspect: string;
  resolution: string;
};

export type FalStatusResponse = {
  status: "queued" | "running" | "done" | "failed";
  videoUrl?: string;
  imageUrl?: string;
  error?: string;
};

export type AgentStep = {
  id: string;
  tool: string;
  args: JsonObject;
  status: "running" | "ok" | "error";
  result?: string;
  ms?: number;
  frameUrl?: string;
  model: ModelId;
  servedBy: string;
};

export type ChatItem =
  | { kind: "user"; id: string; text: string }
  | { kind: "plan"; id: string; items: string[] }
  | { kind: "step"; id: string; step: AgentStep }
  | { kind: "assistant"; id: string; text: string; model: ModelId; servedBy: string }
  | { kind: "error"; id: string; text: string }
  | { kind: "undone"; id: string; text: string };

export type HookVariant = {
  id: string;
  label: string;
  idea: string;
  hook: Hook | null;
  status: "cutting" | "ready" | "ranked" | "failed";
  rank: number | null;
  videoUrl: string | null;
  posterUrl: string | null;
  steps: AgentStep[];
  standing?: { wins: number; ties: number; losses: number; inconclusive?: number };
};

export type GalleryItem = {
  id: string;
  title: string;
  prompt: string;
  model: string;
  src: string;
  poster: string;
  aspect: string;
  durationS: number;
  kind?: "generated" | "edit";
  before?: string;
};
