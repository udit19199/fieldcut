import type { FalSubmitRequest } from "@/lib/contract";
import { requireSession } from "@/lib/server/auth";
import { accountFalKey, falCancel, falStatus } from "@/lib/server/fal";
import { generate } from "@/lib/server/generate";
import { assertSameOrigin, handle, readJson } from "@/lib/server/http";
import { idempotencyKey, remember } from "@/lib/server/idempotency";
import { checkFalSubmit } from "@/lib/server/validate";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  const body: FalSubmitRequest = checkFalSubmit(await readJson<unknown>(req, 4_000_000));
  const id = idempotencyKey(req);
  if (id) {
    return await remember(`fal:${user.id}:${id}`, async () => await generate(user.id, body));
  }
  return await generate(user.id, body);
});

function job(req: Request): { modelId: string; requestId: string } {
  const params = new URL(req.url).searchParams;
  return { modelId: params.get("modelId") ?? "", requestId: params.get("requestId") ?? "" };
}

export const GET = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  const { modelId, requestId } = job(req);
  return await falStatus(modelId, requestId, accountFalKey(user.id));
});

export const PUT = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  const { modelId, requestId } = job(req);
  return await falCancel(modelId, requestId, accountFalKey(user.id));
});
