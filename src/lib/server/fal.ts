import type { FalStatusResponse, FalSubmitRequest, FalSubmitResponse, GenModel } from "@/lib/contract";
import { falInput, MODELS } from "@/lib/models";
import { fetchJson, HttpError } from "./http";

type QueueSubmit = {
  request_id: string;
  response_url: string;
  status_url: string;
  cancel_url: string;
  queue_position: number;
};

type QueueStatus =
  | { status: "IN_QUEUE"; request_id: string; response_url: string; queue_position: number }
  | { status: "IN_PROGRESS"; request_id: string; response_url: string }
  | { status: "COMPLETED"; request_id: string; response_url: string; error?: string; error_type?: string };

type VideoOutput = { video: { url: string } };

type ImageOutput = { images: { url: string; width: number; height: number; content_type: string }[] };

const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const baseUrl = () => process.env.FAL_BASE_URL ?? "https://queue.fal.run";

function findModel(modelId: string): GenModel {
  const model = MODELS.find((m) => m.id === modelId);
  if (!model) throw new HttpError(400, "Unknown model.");
  return model;
}

export async function falSubmit(req: FalSubmitRequest, key: string): Promise<FalSubmitResponse> {
  const model = findModel(req.modelId);
  const reply = await fetchJson<QueueSubmit>(`${baseUrl()}/${model.endpoint}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Key ${key}` },
    body: JSON.stringify(falInput(model, req.input)),
  });
  return { requestId: reply.request_id };
}

async function output(model: GenModel, url: string, init: RequestInit): Promise<FalStatusResponse> {
  if (model.kind === "text-to-image") {
    const { images } = await fetchJson<ImageOutput>(url, init);
    return { status: "done", imageUrl: images[0]?.url };
  }
  const { video } = await fetchJson<VideoOutput>(url, init);
  return { status: "done", videoUrl: video.url };
}

function requestUrl(model: GenModel, requestId: string): string {
  if (!REQUEST_ID.test(requestId)) throw new HttpError(400, "requestId must be a fal request UUID.");
  const app = model.endpoint.split("/").slice(0, 2).join("/");
  return `${baseUrl()}/${app}/requests/${requestId}`;
}

export async function falCancel(
  modelId: string,
  requestId: string,
  key: string,
): Promise<{ status: string }> {
  const url = `${requestUrl(findModel(modelId), requestId)}/cancel`;
  return fetchJson<{ status: string }>(url, { method: "PUT", headers: { authorization: `Key ${key}` } });
}

export async function falStatus(modelId: string, requestId: string, key: string): Promise<FalStatusResponse> {
  const model = findModel(modelId);
  const url = requestUrl(model, requestId);
  const init = { headers: { authorization: `Key ${key}` } };
  const queue = await fetchJson<QueueStatus>(`${url}/status`, init);
  if (queue.status === "IN_QUEUE") return { status: "queued" };
  if (queue.status === "IN_PROGRESS") return { status: "running" };
  if (queue.error) return { status: "failed", error: queue.error };
  return output(model, url, init).catch((error: HttpError) => {
    if (error.status < 500) return { status: "failed", error: error.message };
    throw error;
  });
}
