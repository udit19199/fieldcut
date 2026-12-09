import { listAgents, revokeAgent } from "@/lib/server/account";
import { requireSession } from "@/lib/server/auth";
import { assertSameOrigin, handle } from "@/lib/server/http";

export const GET = handle(async (req) => {
  const { user } = await requireSession(req);
  return { agents: listAgents(user.id) };
});

export const DELETE = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  revokeAgent(user.id, new URL(req.url).searchParams.get("client") ?? "");
  return { agents: listAgents(user.id) };
});
