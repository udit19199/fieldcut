import { createHash, randomBytes } from "node:crypto";

import type { JsonObject } from "@/lib/contract";
import type { McpCall, ServerArgs, ServerCall } from "@/lib/mcp-tools";

import { falKey } from "./fal";
import { HttpError } from "./http";
import { takeDaily, visitorIp } from "./rate-limit";
import { relay } from "./relay";
import { makeStory } from "./story";
import { saveExport, studio } from "./studio";

type ContentBlock = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };

export interface CallToolResult {
  content: ContentBlock[];
  structuredContent?: JsonObject;
  isError?: boolean;
}

const DAILY_CALLS = 600;
const DAILY_CREATES = 50;
const DAILY_CREATES_PER_IP = 20;
const DEFAULT_SECONDS = 20;

const done = (result: JsonObject): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(result) }],
  structuredContent: result,
});

const failed = (text: string): CallToolResult => ({ content: [{ type: "text", text }], isError: true });

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

const connectHelp = (origin: string) =>
  `Open ${origin}/edit, click Connect an agent, and add the server with the command shown there (claude mcp add --transport http fieldcut ${origin}/mcp/<session>). Each editor tab has its own link.`;

type ServerTool<K extends keyof ServerArgs> = (
  args: ServerArgs[K],
  origin: string,
  req: Request,
) => Promise<CallToolResult>;

const onServer: { [K in keyof ServerArgs]: ServerTool<K> } = {
  open_editor: async (args, origin) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(args)) {
      if (value) {
        params.set(key, value);
      }
    }
    return done({
      url: `${origin}/edit${params.size ? `?${params}` : ""}`,
      next: "Ask the person to open the URL, click Connect an agent, and run the command shown. Then call editor_status.",
    });
  },
  create_video: async (args, origin, req) => {
    let key: string;
    try {
      key = falKey(req);
    } catch (error) {
      if (error instanceof HttpError) {
        return failed(error.message);
      }
      throw error;
    }
    if (
      !takeDaily("create", hash(key), DAILY_CREATES) ||
      !takeDaily("create:ip", visitorIp(req), DAILY_CREATES_PER_IP)
    ) {
      return failed("Fieldcut reached its daily limit of new videos. Try again tomorrow.");
    }
    const token = randomBytes(32).toString("base64url");
    const project_url = `${origin}/mcp/${token}`;
    return await studio
      .create(token, {
        prepare: async () => await makeStory(args.idea, args.seconds ?? DEFAULT_SECONDS, key, token),
        save: async (video) => `${origin}/api/studio/${await saveExport(video)}`,
      })
      .then(
        (job_id) =>
          done({
            project_url,
            job_id,
            next: "Call jobs_wait on project_url with this job_id until all_terminal; the result has video_url. Then edit on project_url (sequence_inspect, edit_*, render_frame) and call export_video for a new video_url.",
          }),
        (error: Error) => failed(`Fieldcut could not start the video: ${error.message}`),
      );
  },
};

const isServer = (call: McpCall): call is ServerCall => call.tool in onServer;

const runServer = async <K extends keyof ServerArgs>(
  call: { tool: K; args: ServerArgs[K] },
  origin: string,
  req: Request,
) => await onServer[call.tool](call.args, origin, req);

export async function callTool(
  session: string | null,
  origin: string,
  call: McpCall,
  timeoutS: number,
  req: Request,
): Promise<CallToolResult> {
  if (isServer(call)) {
    return await runServer(call, origin, req);
  }
  if (!session) {
    return failed(`This Fieldcut MCP URL has no editor link. ${connectHelp(origin)}`);
  }
  const generated = studio.has(session);
  if (!generated && !relay.connected(session)) {
    if (call.tool === "editor_status") {
      return done({ connected: false, open_url: `${origin}/edit`, message: connectHelp(origin) });
    }
    return failed(`The Fieldcut editor tab for this link is not connected. ${connectHelp(origin)}`);
  }
  if (!takeDaily("mcp", hash(session), DAILY_CALLS)) {
    return failed(`This link reached its limit of ${DAILY_CALLS} calls today. Try again tomorrow.`);
  }
  const command = { ...call, id: crypto.randomUUID(), client: relay.client(session) ?? "MCP client" };
  const outcome = generated
    ? await studio.call(session, command, timeoutS * 1000)
    : await relay.call(session, command, timeoutS * 1000, req.signal);
  if (!outcome.ok) {
    return failed(outcome.error);
  }
  const result = done(outcome.result);
  if (outcome.image) {
    result.content.unshift({ type: "image", ...outcome.image });
  }
  return result;
}
