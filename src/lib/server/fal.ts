import type { FalStatusResponse, FalSubmitRequest, FalSubmitResponse, GenModel } from "@/lib/contract";
import { falInput, MODELS } from "@/lib/models";
import { fetchJson, HttpError } from "./http";

type QueueStatus = { status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED"; error?: string };

type FalOutput = { video: { url: string } } | { images: [{ url: string }] };

const baseUrl = () => process.env.FAL_BASE_URL ?? "https://queue.fal.run";

function findModel(modelId: string): GenModel {
  const model = MODELS.find((m) => m.id === modelId);
  if (!model) throw new HttpError(400, `Unknown model ${modelId}`);
  return model;
}

export async function falSubmit(req: FalSubmitRequest, key: string): Promise<FalSubmitResponse> {
  const model = findModel(req.modelId);
  const reply = await fetchJson<{ request_id: string }>(`${baseUrl()}/${model.endpoint}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Key ${key}` },
    body: JSON.stringify(falInput(model, req.input)),
  });
  return { requestId: reply.request_id };
}

export async function falStatus(modelId: string, requestId: string, key: string): Promise<FalStatusResponse> {
  const model = findModel(modelId);
  const app = model.endpoint.split("/").slice(0, 2).join("/");
  const url = `${baseUrl()}/${app}/requests/${encodeURIComponent(requestId)}`;
  const init = { headers: { authorization: `Key ${key}` } };
  const queue = await fetchJson<QueueStatus>(`${url}/status`, init);
  if (queue.status === "IN_QUEUE") return { status: "queued" };
  if (queue.status === "IN_PROGRESS") return { status: "running" };
  if (queue.error) return { status: "failed", error: queue.error };
  const output = await fetchJson<FalOutput>(url, init).catch((error: HttpError) => {
    if (error.status < 500) return error;
    throw error;
  });
  if (output instanceof HttpError) return { status: "failed", error: output.message };
  return "video" in output
    ? { status: "done", videoUrl: output.video.url }
    : { status: "done", imageUrl: output.images[0].url };
}
