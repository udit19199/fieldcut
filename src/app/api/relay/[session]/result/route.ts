import { requireSession } from "@/lib/server/auth";
import { fail, foreignOrigin, HttpError, readText } from "@/lib/server/http";
import { relay, SESSION_PATTERN } from "@/lib/server/relay";
import { checkRelayResult } from "@/lib/server/validate";

const MAX_BODY = 4_000_000;

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/relay/[session]/result">,
): Promise<Response> {
  if (foreignOrigin(req)) {
    return fail(403, "Origin not allowed.");
  }
  let user: { id: string };
  try {
    ({ user } = await requireSession(req));
  } catch (error) {
    if (error instanceof HttpError) {
      return fail(error.status, error.message);
    }
    throw error;
  }
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return fail(415, "Send the result as application/json.");
  }
  const { session } = await ctx.params;
  if (!SESSION_PATTERN.test(session)) {
    return fail(404, "Unknown link.");
  }
  let text: string;
  try {
    text = await readText(req, MAX_BODY);
  } catch (error) {
    if (error instanceof HttpError) {
      return fail(error.status, error.message);
    }
    throw error;
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(400, "The result is not JSON.");
  }
  let parsed: { id: string; outcome: Parameters<typeof relay.resolve>[2] };
  try {
    parsed = checkRelayResult(body);
  } catch (error) {
    if (error instanceof HttpError) {
      return fail(error.status, error.message);
    }
    throw error;
  }
  relay.resolve(session, parsed.id, parsed.outcome, user.id);
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
