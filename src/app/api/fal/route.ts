import type { FalSubmitRequest } from "@/lib/contract";
import { requireSession } from "@/lib/server/auth";
import { falCancel, falKey, falStatus, falSubmit } from "@/lib/server/fal";
import { handle, readJson } from "@/lib/server/http";

export const POST = handle(async (req) => {
  await requireSession(req);
  const key = falKey(req);
  return await falSubmit(await readJson<FalSubmitRequest>(req, 4_000_000), key);
});

function job(req: Request): { modelId: string; requestId: string } {
  const params = new URL(req.url).searchParams;
  return { modelId: String(params.get("modelId")), requestId: String(params.get("requestId")) };
}

export const GET = handle(async (req) => {
  await requireSession(req);
  const { modelId, requestId } = job(req);
  return await falStatus(modelId, requestId, falKey(req));
});

export const PUT = handle(async (req) => {
  await requireSession(req);
  const { modelId, requestId } = job(req);
  return await falCancel(modelId, requestId, falKey(req));
});
