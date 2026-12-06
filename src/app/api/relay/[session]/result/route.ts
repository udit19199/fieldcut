import type { RelayOutcome } from "@/lib/mcp-tools";
import { fail } from "@/lib/server/http";
import { relay } from "@/lib/server/relay";

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/relay/[session]/result">,
): Promise<Response> {
  const text = await req.text();
  if (text.length > 4_000_000) return fail(413, "Result too large.");
  const { id, outcome } = JSON.parse(text) as { id: string; outcome: RelayOutcome };
  relay.resolve((await ctx.params).session, id, outcome);
  return new Response(null, { status: 204 });
}
