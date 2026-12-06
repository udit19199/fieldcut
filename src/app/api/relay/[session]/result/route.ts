import type { RelayOutcome } from "@/lib/mcp-tools";
import { fail } from "@/lib/server/http";
import { relay, SESSION_PATTERN } from "@/lib/server/relay";

export async function POST(
  req: Request,
  ctx: RouteContext<"/api/relay/[session]/result">,
): Promise<Response> {
  const { session } = await ctx.params;
  if (!SESSION_PATTERN.test(session)) return fail(404, "Unknown link.");
  const text = await req.text();
  if (text.length > 4_000_000) return fail(413, "Result too large.");
  const { id, outcome } = JSON.parse(text) as { id: string; outcome: RelayOutcome };
  relay.resolve(session, id, outcome);
  return new Response(null, { status: 204 });
}
