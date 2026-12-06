import type { GenModel, JsonObject, ModelKind } from "@/lib/contract";
import type { McpCall, ServerArgs, ServerCall } from "@/lib/mcp-tools";
import { MODELS, modelOf, priceUsd } from "@/lib/models";
import { CAMERA_PRESETS } from "@/lib/presets";
import { takeDaily } from "./rate-limit";
import { relay } from "./relay";

type ContentBlock = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

export type CallToolResult = { content: ContentBlock[]; structuredContent?: JsonObject; isError?: boolean };

const DAILY_CALLS = 600;

const KINDS: Record<"video" | "image", ModelKind> = { video: "text-to-video", image: "text-to-image" };

const done = (result: JsonObject): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(result) }],
  structuredContent: result,
});

const failed = (text: string): CallToolResult => ({ content: [{ type: "text", text }], isError: true });

const connectHelp = (origin: string) =>
  `Open ${origin}/edit, click Connect an agent, and add the server with the command shown there (claude mcp add --transport http fieldcut ${origin}/mcp/<session>). Each editor tab has its own link.`;

function modelEntry(model: GenModel): JsonObject {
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

const onServer: { [K in keyof ServerArgs]: (args: ServerArgs[K], origin: string) => CallToolResult } = {
  open_editor: (args, origin) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(args)) if (value) params.set(key, value);
    return done({
      url: `${origin}/edit${params.size ? `?${params}` : ""}`,
      next: "Ask the person to open the URL, click Connect an agent, and run the command shown. Then call editor_status.",
    });
  },
  models_explore: (args) => {
    const kind = args.type && KINDS[args.type];
    return done({
      models: MODELS.filter((model) => !kind || model.kind === kind).map(modelEntry),
      note: "image-to-video models need a start image and are only available on the Create page.",
    });
  },
  list_presets: () => done({ catalog: "camera_moves", presets: CAMERA_PRESETS }),
  estimate_cost: (args) => {
    const model = modelOf(args.model);
    const { resolution } = args;
    if (model.pricePerImage === undefined && !model.resolutions.includes(resolution)) {
      return failed(`${model.id} takes resolution ${model.resolutions.join(", ")}, not ${resolution}.`);
    }
    const usd = priceUsd(model, { prompt: "", durationS: args.duration_s, aspect: "", resolution });
    return done({ model: model.id, usd: Math.round(usd * 1000) / 1000 });
  },
};

const isServer = (call: McpCall): call is ServerCall => call.tool in onServer;

const runServer = <K extends keyof ServerArgs>(call: { tool: K; args: ServerArgs[K] }, origin: string) =>
  onServer[call.tool](call.args, origin);

export async function callTool(
  session: string | null,
  origin: string,
  call: McpCall,
  timeoutS: number,
): Promise<CallToolResult> {
  if (!session) return failed(`This Fieldcut MCP URL has no editor link. ${connectHelp(origin)}`);
  if (!takeDaily("mcp", session, DAILY_CALLS)) {
    return failed(`This link reached its limit of ${DAILY_CALLS} calls today. Try again tomorrow.`);
  }
  if (isServer(call)) return runServer(call, origin);
  if (!relay.connected(session)) {
    if (call.tool === "editor_status") {
      return done({ connected: false, open_url: `${origin}/edit`, message: connectHelp(origin) });
    }
    return failed(`The Fieldcut editor tab for this link is not connected. ${connectHelp(origin)}`);
  }
  const client = relay.client(session) ?? "MCP client";
  const outcome = await relay.call(session, { ...call, id: crypto.randomUUID(), client }, timeoutS * 1000);
  if (!outcome.ok) return failed(outcome.error);
  const result = done(outcome.result);
  if (outcome.image) result.content.unshift({ type: "image", ...outcome.image });
  return result;
}
