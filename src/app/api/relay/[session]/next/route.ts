import { fail, foreignOrigin } from "@/lib/server/http";
import { relay, SESSION_PATTERN } from "@/lib/server/relay";

export const maxDuration = 60;

export async function GET(req: Request, ctx: RouteContext<"/api/relay/[session]/next">): Promise<Response> {
  if (foreignOrigin(req)) {
    return fail(403, "Origin not allowed.");
  }
  const { session } = await ctx.params;
  if (!SESSION_PATTERN.test(session)) {
    return fail(404, "Unknown link.");
  }
  const poll = await relay.next(session, 12_000, req.signal);
  return Response.json(poll, { headers: { "cache-control": "no-store" } });
}
