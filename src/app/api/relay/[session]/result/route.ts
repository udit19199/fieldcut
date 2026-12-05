import type { RelayOutcome } from "@/lib/mcp-tools";
import { fail } from "@/lib/server/http";
import { relay, SESSION_PATTERN } from "@/lib/server/relay";

const MAX_RESULT = 4_000_000;

type ResultBody = { id?: unknown; outcome?: { ok?: unknown } };

function parse(text: string): ResultBody | null {
  try {
    return JSON.parse(text) as ResultBody;
  } catch {
    return null;
  }
}

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/relay/[session]/result">,
): Promise<Response> {
  const { session } = await ctx.params;
  if (!SESSION_PATTERN.test(session)) return fail(404, "Unknown link.");
  const text = await req.text();
  if (text.length > MAX_RESULT) return fail(413, "Result too large.");
  const body = parse(text);
  if (typeof body?.id !== "string" || typeof body.outcome?.ok !== "boolean") return fail(400, "Bad result.");
  return relay.resolve(session, body.id, body.outcome as RelayOutcome)
    ? new Response(null, { status: 204 })
    : fail(410, "No call is waiting for this result.");
}
