import type { FalSubmitRequest } from "@/lib/contract";
import { falCancel, falStatus, falSubmit } from "@/lib/server/fal";
import { HttpError, handle, readJson } from "@/lib/server/http";

function falKey(req: Request): string {
  const key = req.headers.get("x-fal-key");
  if (!key)
    throw new HttpError(401, "Paste your fal.ai key to generate. It is sent in the x-fal-key header.");
  return key;
}

export const POST = handle(async (req) => {
  const key = falKey(req);
  return falSubmit(await readJson<FalSubmitRequest>(req, 4_000_000), key);
});

function job(req: Request): { modelId: string; requestId: string } {
  const params = new URL(req.url).searchParams;
  return { modelId: String(params.get("modelId")), requestId: String(params.get("requestId")) };
}

export const GET = handle(async (req) => {
  const { modelId, requestId } = job(req);
  return falStatus(modelId, requestId, falKey(req));
});

export const PUT = handle(async (req) => {
  const { modelId, requestId } = job(req);
  return falCancel(modelId, requestId, falKey(req));
});
