import { relay } from "@/lib/server/relay";

export const maxDuration = 60;

export async function GET(req: Request, ctx: RouteContext<"/api/relay/[session]/next">): Promise<Response> {
  const poll = await relay.next((await ctx.params).session, 20_000, req.signal);
  return Response.json(poll, { headers: { "cache-control": "no-store" } });
}
