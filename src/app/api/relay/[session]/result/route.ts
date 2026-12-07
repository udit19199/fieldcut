import type { RelayOutcome } from "@/lib/mcp-tools";
import { declaredTooLarge, fail, foreignOrigin, parseJson } from "@/lib/server/http";
import { relay, SESSION_PATTERN } from "@/lib/server/relay";

const MAX_BODY = 4_000_000;

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/relay/[session]/result">,
): Promise<Response> {
  if (foreignOrigin(req)) {
    return fail(403, "Origin not allowed.");
  }
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return fail(415, "Send the result as application/json.");
  }
  const { session } = await ctx.params;
  if (!SESSION_PATTERN.test(session)) {
    return fail(404, "Unknown link.");
  }
  if (declaredTooLarge(req, MAX_BODY)) {
    return fail(413, "Result too large.");
  }
  const text = await req.text();
  if (text.length > MAX_BODY) {
    return fail(413, "Result too large.");
  }
  const body = parseJson<{ id: string; outcome: RelayOutcome } | string | number | boolean | null>(text);
  if (typeof body !== "object" || body === null) {
    return fail(400, "The result is not a JSON object.");
  }
  relay.resolve(session, body.id, body.outcome);
  return new Response(null, { status: 204 });
}
