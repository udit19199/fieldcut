import { requireSession } from "@/lib/server/auth";
import { fail, foreignOrigin, HttpError } from "@/lib/server/http";
import { retryAfterSeconds, takeDaily } from "@/lib/server/rate-limit";
import { RelayForeignError, RelayLimitError, relay, SESSION_PATTERN } from "@/lib/server/relay";

export const maxDuration = 60;

export async function GET(req: Request, ctx: RouteContext<"/api/relay/[session]/next">): Promise<Response> {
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
  const { session } = await ctx.params;
  if (!SESSION_PATTERN.test(session)) {
    return fail(404, "Unknown link.");
  }
  if (!relay.known(session) && !takeDaily("relay:new", user.id, 100)) {
    return fail(429, "Daily limit of 100 new editor links reached. Try again tomorrow.", {
      "retry-after": String(retryAfterSeconds()),
    });
  }
  const raw = new URL(req.url).searchParams.get("wait");
  const wait = raw === null ? 12 : Number(raw);
  const waitMs = Number.isFinite(wait) ? Math.min(20, Math.max(1, wait)) * 1000 : 12_000;
  try {
    const poll = await relay.next(session, user.id, waitMs, req.signal);
    return Response.json(poll, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof RelayForeignError) {
      return fail(404, "Unknown link.");
    }
    if (error instanceof RelayLimitError) {
      return fail(429, error.message, { "retry-after": "60" });
    }
    throw error;
  }
}
