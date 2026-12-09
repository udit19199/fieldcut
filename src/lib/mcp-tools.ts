import type { JsonObject, JsonSchema, ObjectSchema } from "./contract";
import type { EditorTool } from "./filmcraft/tools";
import { toolSpecs } from "./filmcraft/tools";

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
  apply_hook: Revision & { id: "hook-1" | "hook-2" | "hook-3" };
};

export type ServerArgs = {
  open_editor: { instruction?: string; sample?: "car-fragrance" };
  create_video: { idea: string; seconds?: number };
  account_status: None;
  spend_ledger: { days?: number };
};

export type EditCall = { tool: `${typeof EDIT_PREFIX}${string}`; args: Revision & JsonObject };

export type TabCall = { [K in keyof TabArgs]: { tool: K; args: TabArgs[K] } }[keyof TabArgs] | EditCall;

export type ServerCall = { [K in keyof ServerArgs]: { tool: K; args: ServerArgs[K] } }[keyof ServerArgs];

export type McpCall = TabCall | ServerCall;

export type RelayCommand = TabCall & { id: string; client: string };

export type RelayOutcome =
  | { ok: true; result: JsonObject; image?: { data: string; mimeType: string } }
  | { ok: false; error: string };

export type RelayPoll = { command: RelayCommand | null; client: string | null };

export type JobView = {
  job_id: string;
  kind: "export" | "hooks" | "create";
  status: "queued" | "running" | "completed" | "failed";
  progress: number;
  error?: string;
  result?: JsonObject;
};

export const EDIT_PREFIX = "edit_";

export const isEdit = (call: TabCall): call is EditCall => call.tool.startsWith(EDIT_PREFIX);

const HIDDEN_EDITOR_TOOLS = new Set(["get_timeline", "undo"]);

const IDEMPOTENT = new Set(["move_clip", "set_speed", "zoom", "set_volume", "set_aspect"]);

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
  timeoutS = 18,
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

export const EDITOR_TOOLS = toolSpecs.filter((spec) => !HIDDEN_EDITOR_TOOLS.has(spec.name));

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
    { destructive: spec.name === "delete_clip", idempotent: IDEMPOTENT.has(spec.name) },
  ),
);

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
    "Get the URL that opens the Fieldcut editor. Use it when no tab is connected. The person opens it, clicks Connect an agent and runs the command shown; each tab has its own link. instruction pre-fills the editor's assistant once the clip is open; the person sends it.",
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
    "create_video",
    "Make a new 15–30 s vertical video from an idea or a post, paid with the account's own fal.ai key within its daily spend cap (about $0.20 a video). Returns {project, job_id, watch_url}. Call jobs_wait with that project until all_terminal: the result has video_url (the MP4), the plan and fal_cost_usd. Then edit the same project with sequence_inspect, edit_* and render_frame, and call export_video for a new video_url.",
    {
      idea: {
        type: "string",
        minLength: 1,
        maxLength: 4000,
        description: "The idea, or the full text of a post.",
      },
      seconds: { type: "integer", minimum: 15, maximum: 30, description: "Target length. Default 20." },
    },
    ["idea"],
    { open: true },
    "server",
    120,
  ),
  tool(
    "account_status",
    "Read the account this connection acts for: which provider keys are saved (last 4 characters only), the daily spend cap, what was spent today, this connection's permissions and the rate limits.",
    {},
    [],
    { read: true },
    "server",
  ),
  tool(
    "spend_ledger",
    "Read the account's spend ledger: every paid call with its reserved and actual cost in US dollars, newest first, plus the total.",
    {
      days: {
        type: "integer",
        minimum: 1,
        maximum: 30,
        description: "How many days back, today included. Default 1.",
      },
    },
    [],
    { read: true },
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
    "Wait up to timeout_seconds (at most 15, 0 for a snapshot) for jobs from export_video or cut_hooks. Returns {jobs:[{job_id, status, progress, error?, result?}], all_terminal, poll_after_seconds}. When all_terminal is false, wait poll_after_seconds and call again.",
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
    { id: { type: "string", enum: ["hook-1", "hook-2", "hook-3"] }, expected_revision: REVISION },
    ["id"],
    {},
  ),
];

const SPEND_TOOLS = new Set(["create_video", "cut_hooks"]);

export const scopeOf = (tool: McpTool): "fieldcut:read" | "fieldcut:edit" | "fieldcut:spend" =>
  SPEND_TOOLS.has(tool.name)
    ? "fieldcut:spend"
    : tool.annotations.readOnlyHint
      ? "fieldcut:read"
      : "fieldcut:edit";

const PROJECT: JsonSchema = {
  type: "string",
  minLength: 1,
  maxLength: 64,
  description: "The project id from create_video.",
};

export const SESSION_TOOLS = MCP_TOOLS.filter((entry) => entry.where === "tab");

export const ACCOUNT_TOOLS = MCP_TOOLS.map((entry) =>
  entry.where === "server"
    ? entry
    : {
        ...entry,
        inputSchema: {
          ...entry.inputSchema,
          properties: { project: PROJECT, ...entry.inputSchema.properties },
          required: ["project", ...(entry.inputSchema.required ?? [])],
        },
      },
);
