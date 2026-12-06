import type { FalSubmitRequest, GenModel, JsonObject, JsonSchema, ObjectSchema } from "./contract";
import { type EditorTool, toolSpecs } from "./filmcraft/tools";
import { MODELS, modelOf, priceUsd } from "./models";
import { CAMERA_PRESETS, withPreset } from "./presets";

type ToolAnnotations = {
  title: string;
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
};

export type McpTool = {
  name: string;
  title: string;
  description: string;
  inputSchema: ObjectSchema;
  annotations: ToolAnnotations;
  where: "server" | "tab";
  timeoutS: number;
};

type Revision = { expected_revision?: number };

type None = Record<string, never>;

export type TabArgs = {
  editor_status: None;
  sequence_inspect: None;
  undo: Revision;
  command_batch: Revision & { steps: { tool: EditorTool; args: JsonObject }[]; stop_on_error?: boolean };
  render_frame: { seconds: number };
  export_video: { start_s?: number; end_s?: number };
  jobs_wait: { jobs: string[]; timeout_seconds?: number };
  cut_hooks: { brief?: string };
  apply_hook: { id: "hook-1" | "hook-2" | "hook-3" };
  generate_video: {
    model: string;
    prompt: string;
    duration_s: number;
    aspect_ratio: string;
    resolution: string;
    preset_id?: string;
  };
  generate_image: { model: string; prompt: string; aspect_ratio: string };
  media_to_editor: { job_id: string };
};

export type ServerArgs = {
  open_editor: { instruction?: string; sample?: "car-fragrance" };
  models_explore: { type?: "video" | "image" };
  estimate_cost: { model: string; duration_s: number; resolution: string };
  list_presets: { catalog: "camera_moves" };
};

export type EditCall = { tool: `${typeof EDIT_PREFIX}${string}`; args: Revision & JsonObject };

export type TabCall = { [K in keyof TabArgs]: { tool: K; args: TabArgs[K] } }[keyof TabArgs] | EditCall;

export type ServerCall = { [K in keyof ServerArgs]: { tool: K; args: ServerArgs[K] } }[keyof ServerArgs];

export type McpCall = TabCall | ServerCall;

export type GenerateCall = Extract<TabCall, { tool: "generate_video" | "generate_image" }>;

export type RelayCommand = TabCall & { id: string; client: string };

export type RelayOutcome =
  | { ok: true; result: JsonObject; image?: { data: string; mimeType: string } }
  | { ok: false; error: string };

export type RelayPoll = { command: RelayCommand | null; client: string | null };

export type JobView = {
  job_id: string;
  kind: "export" | "hooks" | "video" | "image";
  status: "queued" | "running" | "completed" | "failed";
  progress: number;
  url?: string;
  error?: string;
  result?: JsonObject;
};

export const EDIT_PREFIX = "edit_";

export const isEdit = (call: TabCall): call is EditCall => call.tool.startsWith(EDIT_PREFIX);

const HIDDEN_EDITOR_TOOLS = ["get_timeline", "undo"];

const IDEMPOTENT = ["move_clip", "set_speed", "zoom", "set_volume", "set_aspect"];

type Hints = { read?: boolean; destructive?: boolean; idempotent?: boolean; open?: boolean };

const titleOf = (name: string): string => {
  const words = name.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

function tool(
  name: string,
  description: string,
  properties: Record<string, JsonSchema>,
  required: string[],
  hints: Hints,
  where: McpTool["where"] = "tab",
  timeoutS = 60,
): McpTool {
  const title = titleOf(name);
  return {
    name,
    title,
    description,
    inputSchema: { type: "object", properties, required, additionalProperties: false },
    annotations: {
      title,
      readOnlyHint: hints.read ?? false,
      destructiveHint: hints.destructive ?? false,
      idempotentHint: hints.idempotent ?? hints.read ?? false,
      openWorldHint: hints.open ?? false,
    },
    where,
    timeoutS,
  };
}

const REVISION: JsonSchema = {
  type: "integer",
  description:
    "Optional. The revision you last saw. When the timeline has changed since, the call fails with a conflict and changes nothing.",
};

const EDIT_RESULT =
  'Returns {ok, revision, timeline, verified}. verified stays "not_checked" until you call render_frame after the change.';

export const EDITOR_TOOLS = toolSpecs.filter((spec) => !HIDDEN_EDITOR_TOOLS.includes(spec.name));

const MCP_NAMES: Record<string, string> = Object.fromEntries([
  ["get_timeline", "sequence_inspect"],
  ...EDITOR_TOOLS.filter((spec) => spec.name.includes("_")).map((spec) => [
    spec.name,
    EDIT_PREFIX + spec.name,
  ]),
]);

const NAME_PATTERN = new RegExp(`\\b(${Object.keys(MCP_NAMES).join("|")})\\b`, "g");

export const asMcp = (text: string): string => text.replace(NAME_PATTERN, (name) => MCP_NAMES[name] ?? name);

const editTools: McpTool[] = EDITOR_TOOLS.map((spec) =>
  tool(
    EDIT_PREFIX + spec.name,
    asMcp(`${spec.description} ${EDIT_RESULT}`),
    {
      ...Object.fromEntries(
        Object.entries(spec.parameters.properties).map(([name, schema]) => [
          name,
          schema.description === undefined ? schema : { ...schema, description: asMcp(schema.description) },
        ]),
      ),
      expected_revision: REVISION,
    },
    spec.parameters.required ?? [],
    { destructive: spec.name === "delete_clip", idempotent: IDEMPOTENT.includes(spec.name) },
  ),
);

const VIDEO_MODELS = MODELS.filter((model) => model.kind === "text-to-video");
const IMAGE_MODELS = MODELS.filter((model) => model.kind === "text-to-image");

export const MCP_TOOLS: McpTool[] = [
  tool(
    "editor_status",
    "Call this first. Says whether a Fieldcut editor tab is connected to this link, and gives the open clip, its length, the timeline revision and whether the current revision was checked with a frame. When connected is false, give the person open_url.",
    {},
    [],
    { read: true },
    "tab",
    15,
  ),
  tool(
    "open_editor",
    "Get the URL that opens the Fieldcut editor. Use it when no tab is connected. The person opens it, clicks Connect an agent and runs the command shown; each tab has its own link. instruction is run by the editor's built-in assistant once the clip is open.",
    {
      instruction: {
        type: "string",
        maxLength: 2000,
        description: "Optional edit for the built-in assistant.",
      },
      sample: { type: "string", enum: ["car-fragrance"], description: "Open the sample advert." },
    },
    [],
    { read: true, idempotent: true },
    "server",
  ),
  tool(
    "sequence_inspect",
    "Read the timeline: video and audio clips with ids and times in seconds, titles, per-clip effects and transitions, plus a one-line summary and the revision. Clip ids change after a split; use the latest ids.",
    {},
    [],
    { read: true },
  ),
  ...editTools,
  tool(
    "undo",
    "Undo the last edit. A whole command_batch counts as one edit. Returns {ok, revision, timeline, verified}.",
    { expected_revision: REVISION },
    [],
    {},
  ),
  tool(
    "command_batch",
    "Run several edits in order in one call. Each step is {tool, args}, where tool is the name of an edit_ tool without its edit_ prefix (the enum lists them). With stop_on_error true (the default) the first failing step rolls the whole batch back and nothing changes. Returns {completed, failed, results, revision, timeline, verified}.",
    {
      steps: {
        type: "array",
        minItems: 1,
        maxItems: 20,
        items: {
          type: "object",
          properties: {
            tool: { type: "string", enum: EDITOR_TOOLS.map((spec) => spec.name) },
            args: { type: "object" },
          },
          required: ["tool", "args"],
          additionalProperties: false,
        },
      },
      stop_on_error: {
        type: "boolean",
        description: "Default true: roll everything back on the first error.",
      },
      expected_revision: REVISION,
    },
    ["steps"],
    {},
    "tab",
    120,
  ),
  tool(
    "render_frame",
    "Render the edited video at a time in seconds and return the picture (JPEG, at most 960 px wide). Use it after every change to the picture to check the result. Read-only.",
    { seconds: { type: "number", minimum: 0, description: "Timeline time in seconds." } },
    ["seconds"],
    { read: true },
  ),
  tool(
    "export_video",
    "Start an MP4 export of the timeline, or of start_s to end_s, in the editor tab. Returns a job_id for jobs_wait. The finished MP4 stays in the tab, where the person downloads it from the Export panel; the job result gives its size and length.",
    {
      start_s: { type: "number", minimum: 0, description: "Optional start of the range in seconds." },
      end_s: { type: "number", minimum: 0, description: "Optional end of the range in seconds." },
    },
    [],
    {},
    "tab",
    120,
  ),
  tool(
    "jobs_wait",
    "Wait up to timeout_seconds (at most 15, 0 for a snapshot) for jobs from export_video, cut_hooks, generate_video or generate_image. Returns {jobs:[{job_id, status, progress, url?, error?, result?}], all_terminal, poll_after_seconds}. When all_terminal is false, wait poll_after_seconds and call again.",
    {
      jobs: { type: "array", minItems: 1, maxItems: 12, items: { type: "string" } },
      timeout_seconds: { type: "number", minimum: 0, maximum: 15, description: "Default 15." },
    },
    ["jobs"],
    { read: true },
    "tab",
    60,
  ),
  tool(
    "cut_hooks",
    "Start the Hook Lab in the tab: it writes three different openings for the brief, cuts each into the first three seconds of the video, and ranks them. Returns a job_id for jobs_wait; the result lists the openings with picture, on_screen_text, speech, sound, rank, ranked_by and the rationale. Uses model calls and takes minutes. The timeline is left as it was; use apply_hook to keep one.",
    { brief: { type: "string", maxLength: 8000, description: "Optional product, audience and offer." } },
    [],
    { open: true },
    "tab",
    120,
  ),
  tool(
    "apply_hook",
    "Replace the timeline with one of the openings cut by cut_hooks. Returns {ok, revision, timeline, verified}.",
    { id: { type: "string", enum: ["hook-1", "hook-2", "hook-3"] } },
    ["id"],
    {},
  ),
  tool(
    "models_explore",
    "List the generation models with their durations, aspect ratios, resolutions and prices in USD.",
    { type: { type: "string", enum: ["video", "image"] } },
    [],
    { read: true },
    "server",
  ),
  tool(
    "estimate_cost",
    "Price one generation in USD without running it. For image models duration_s is ignored.",
    {
      model: { type: "string", enum: MODELS.map((model) => model.id) },
      duration_s: { type: "integer", minimum: 0 },
      resolution: { type: "string" },
    },
    ["model", "duration_s", "resolution"],
    { read: true },
    "server",
  ),
  tool(
    "list_presets",
    "List the named camera moves. Pass a preset_id to generate_video to add the move to the prompt.",
    { catalog: { type: "string", enum: ["camera_moves"] } },
    ["catalog"],
    { read: true },
    "server",
  ),
  tool(
    "generate_video",
    "Generate a video from text through fal.ai, using the fal key saved in the person's browser. This spends the person's fal credit; call estimate_cost first. Returns a job_id for jobs_wait (about 1 to 6 minutes); then media_to_editor loads it into the editor.",
    {
      model: { type: "string", enum: VIDEO_MODELS.map((model) => model.id) },
      prompt: { type: "string", minLength: 1, maxLength: 2000 },
      duration_s: { type: "integer", minimum: 1 },
      aspect_ratio: { type: "string" },
      resolution: { type: "string" },
      preset_id: { type: "string", enum: CAMERA_PRESETS.map((preset) => preset.id) },
    },
    ["model", "prompt", "duration_s", "aspect_ratio", "resolution"],
    { open: true },
  ),
  tool(
    "generate_image",
    "Generate an image from text through fal.ai, using the fal key saved in the person's browser. Spends the person's fal credit. Returns a job_id for jobs_wait.",
    {
      model: { type: "string", enum: IMAGE_MODELS.map((model) => model.id) },
      prompt: { type: "string", minLength: 1, maxLength: 2000 },
      aspect_ratio: { type: "string" },
    },
    ["model", "prompt", "aspect_ratio"],
    { open: true },
  ),
  tool(
    "media_to_editor",
    "Load a finished generate_video job into the editor as the new clip. This replaces the open timeline. Returns {ok, revision, timeline, verified}.",
    { job_id: { type: "string" } },
    ["job_id"],
    { destructive: true },
  ),
];

export type GenPlan = { request: FalSubmitRequest; model: GenModel; costUsd: number };

export function planGeneration({
  tool,
  args,
}: GenerateCall): { ok: true; plan: GenPlan } | { ok: false; error: string } {
  const model = modelOf(args.model);
  const aspect = args.aspect_ratio;
  const video = tool === "generate_video" ? args : null;
  const durationS = video?.duration_s ?? 0;
  const resolution = video?.resolution ?? model.resolutions[0] ?? "";
  const refuse = (error: string) => ({ ok: false as const, error });
  if (!model.aspects.includes(aspect)) {
    return refuse(`${model.id} takes aspect_ratio ${model.aspects.join(", ")}, not ${aspect}.`);
  }
  if (video && !model.durations.includes(durationS)) {
    return refuse(
      `${model.id} takes duration_s ${model.durations[0]} to ${model.durations.at(-1)}, not ${durationS}.`,
    );
  }
  if (!model.resolutions.includes(resolution)) {
    return refuse(`${model.id} takes resolution ${model.resolutions.join(", ")}, not ${resolution}.`);
  }
  const preset = CAMERA_PRESETS.find((entry) => entry.id === video?.preset_id) ?? null;
  const input = { prompt: withPreset(args.prompt, null, preset), durationS, aspect, resolution };
  return {
    ok: true,
    plan: { request: { modelId: model.id, input }, model, costUsd: priceUsd(model, input) },
  };
}
