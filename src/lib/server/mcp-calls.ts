import type { GenModel } from "@/lib/contract";
import { type McpTool, planGeneration, type RelayOutcome } from "@/lib/mcp-tools";
import { MODELS, priceUsd } from "@/lib/models";
import { CAMERA_PRESETS } from "@/lib/presets";
import { takeDaily } from "./rate-limit";
import { relay } from "./relay";

type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

export type ToolCallResult = {
  content: Content[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

export type CallContext = { session: string | null; origin: string };

const DAILY_CALLS = 600;
const MAX_ARGS = 64_000;

const done = (result: Record<string, unknown>): ToolCallResult => ({
  content: [{ type: "text", text: JSON.stringify(result) }],
  structuredContent: result,
});

const failed = (text: string): ToolCallResult => ({ content: [{ type: "text", text }], isError: true });

const connectHelp = (origin: string) =>
  `Open ${origin}/edit, click Connect an agent, and add the server with the command shown there (claude mcp add --transport http fieldcut ${origin}/mcp/<session>). Each editor tab has its own link.`;

function modelEntry(model: GenModel): Record<string, unknown> {
  const base = {
    id: model.id,
    label: model.label,
    kind: model.kind,
    aspect_ratios: model.aspects,
    resolutions: model.resolutions,
  };
  if (model.pricePerImage !== undefined) return { ...base, usd_per_image: model.pricePerImage };
  return {
    ...base,
    duration_s: { min: model.durations[0], max: model.durations.at(-1) },
    usd_per_second: Object.fromEntries(
      model.resolutions.map((resolution) => [
        resolution,
        priceUsd(model, { prompt: "", durationS: 1, aspect: "", resolution }),
      ]),
    ),
  };
}

function onServer(tool: string, args: Record<string, unknown>, origin: string): ToolCallResult {
  if (tool === "open_editor") {
    const params = new URLSearchParams();
    if (typeof args.sample === "string") params.set("sample", args.sample);
    if (typeof args.instruction === "string") params.set("instruction", args.instruction);
    const query = params.size ? `?${params}` : "";
    return done({
      url: `${origin}/edit${query}`,
      next: "Ask the person to open the URL, click Connect an agent, and run the command shown. Then call editor_status.",
    });
  }
  if (tool === "models_explore") {
    const kinds =
      args.type === "image" ? ["text-to-image"] : args.type === "video" ? ["text-to-video"] : null;
    return done({
      models: MODELS.filter((model) => !kinds || kinds.includes(model.kind)).map(modelEntry),
      note: "image-to-video models need a start image and are only available on the Create page.",
    });
  }
  if (tool === "list_presets") return done({ catalog: "camera_moves", presets: CAMERA_PRESETS });
  const model = MODELS.find((entry) => entry.id === args.model) as GenModel;
  const resolution = String(args.resolution);
  if (model.pricePerImage === undefined && !model.resolutions.includes(resolution)) {
    return failed(`${model.id} takes resolution ${model.resolutions.join(", ")}, not ${resolution}.`);
  }
  const usd = priceUsd(model, { prompt: "", durationS: Number(args.duration_s), aspect: "", resolution });
  return done({ model: model.id, usd: Math.round(usd * 1000) / 1000 });
}

function fromOutcome(outcome: RelayOutcome): ToolCallResult {
  if (!outcome.ok) return failed(outcome.error);
  const result = done(outcome.result);
  if (outcome.image) result.content.unshift({ type: "image", ...outcome.image });
  return result;
}

export async function callTool(
  context: CallContext,
  tool: McpTool,
  args: Record<string, unknown>,
): Promise<ToolCallResult> {
  const { session, origin } = context;
  if (!session) return failed(`This Fieldcut MCP URL has no editor link. ${connectHelp(origin)}`);
  if (!takeDaily("mcp", session, DAILY_CALLS)) {
    return failed(`This link reached its limit of ${DAILY_CALLS} calls today. Try again tomorrow.`);
  }
  if (tool.where === "server") return onServer(tool.name, args, origin);
  if (tool.name.startsWith("generate_")) {
    const plan = planGeneration(tool.name, args);
    if (typeof plan === "string") return failed(plan);
  }
  if (!relay.connected(session)) {
    if (tool.name === "editor_status") {
      return done({ connected: false, open_url: `${origin}/edit`, message: connectHelp(origin) });
    }
    return failed(`The Fieldcut editor tab for this link is not connected. ${connectHelp(origin)}`);
  }
  if (JSON.stringify(args).length > MAX_ARGS) return failed("The arguments are too large.");
  const client = relay.client(session) ?? "MCP client";
  const outcome = await relay.call(
    session,
    { id: crypto.randomUUID(), tool: tool.name, args, client },
    tool.timeoutS * 1000,
  );
  return fromOutcome(outcome);
}
