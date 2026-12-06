import type { FalSubmitRequest } from "@/lib/contract";
import { falStatus, falSubmit } from "@/lib/server/fal";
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

export const GET = handle(async (req) => {
  const key = falKey(req);
  const params = new URL(req.url).searchParams;
  return falStatus(String(params.get("modelId")), String(params.get("requestId")), key);
});
