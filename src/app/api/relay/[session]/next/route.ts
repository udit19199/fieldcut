import { fail } from "@/lib/server/http";
import { relay, SESSION_PATTERN } from "@/lib/server/relay";

export const maxDuration = 60;

export async function GET(req: Request, ctx: RouteContext<"/api/relay/[session]/next">): Promise<Response> {
  const { session } = await ctx.params;
  if (!SESSION_PATTERN.test(session)) return fail(404, "Unknown link.");
  const wait = Math.min(25, Math.max(0, Number(new URL(req.url).searchParams.get("wait") ?? 20) || 0));
  const poll = await relay.next(session, wait * 1000, req.signal);
  return Response.json(poll, { headers: { "cache-control": "no-store" } });
}
