import type { FalSubmitRequest } from "@/lib/contract";
import { falStatus, falSubmit } from "@/lib/server/fal";
import { errorResponse, fail } from "@/lib/server/http";

const MISSING_KEY = "Paste your fal.ai key to generate. It is sent in the x-fal-key header.";

export async function POST(req: Request): Promise<Response> {
  const key = req.headers.get("x-fal-key");
  if (!key) return fail(401, MISSING_KEY);
  try {
    return Response.json(await falSubmit((await req.json()) as FalSubmitRequest, key));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function GET(req: Request): Promise<Response> {
  const key = req.headers.get("x-fal-key");
  if (!key) return fail(401, MISSING_KEY);
  const params = new URL(req.url).searchParams;
  const modelId = params.get("modelId");
  const requestId = params.get("requestId");
  if (!modelId || !requestId) return fail(400, "modelId and requestId are required.");
  try {
    return Response.json(await falStatus(modelId, requestId, key));
  } catch (error) {
    return errorResponse(error);
  }
}
