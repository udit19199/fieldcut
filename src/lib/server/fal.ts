import type { FalStatusResponse, FalSubmitRequest, FalSubmitResponse, GenModel } from "@/lib/contract";
import { falInput, MODELS } from "@/lib/models";
import { env } from "./env";
import { HttpError, postJson } from "./http";

type QueueStatus = { status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED"; error?: string };

type FalOutput = { video?: { url: string }; images?: { url: string }[] };

export function findModel(modelId: string): GenModel {
  const model = MODELS.find((m) => m.id === modelId);
  if (!model) throw new HttpError(400, `Unknown model ${modelId}`);
  return model;
}

const baseUrl = () => env("FAL_BASE_URL") ?? "https://queue.fal.run";

function requestUrl(model: GenModel, requestId: string): string {
  const app = model.endpoint.split("/").slice(0, 2).join("/");
  return `${baseUrl()}/${app}/requests/${encodeURIComponent(requestId)}`;
}

async function getJson<T>(url: string, key: string): Promise<T> {
  const res = await fetch(url, { headers: { authorization: `Key ${key}` } });
  if (!res.ok) throw new HttpError(res.status, (await res.text()).slice(0, 500));
  return (await res.json()) as T;
}

export async function falSubmit(req: FalSubmitRequest, key: string): Promise<FalSubmitResponse> {
  const model = findModel(req.modelId);
  const reply = await postJson<{ request_id: string }>(
    `${baseUrl()}/${model.endpoint}`,
    { authorization: `Key ${key}` },
    falInput(model, req.input),
  );
  return { requestId: reply.request_id };
}

export async function falStatus(modelId: string, requestId: string, key: string): Promise<FalStatusResponse> {
  const model = findModel(modelId);
  const url = requestUrl(model, requestId);
  const queue = await getJson<QueueStatus>(`${url}/status`, key);
  if (queue.status === "IN_QUEUE") return { status: "queued" };
  if (queue.status === "IN_PROGRESS") return { status: "running" };
  if (queue.error) return { status: "failed", error: queue.error };
  const output = await getJson<FalOutput>(url, key).catch((error: unknown) => {
    if (error instanceof HttpError && error.status < 500) return error;
    throw error;
  });
  if (output instanceof HttpError) return { status: "failed", error: output.message };
  const mediaUrl = output.video?.url ?? output.images?.[0]?.url;
  if (!mediaUrl) return { status: "failed", error: "fal returned no media URL" };
  return model.kind === "text-to-image"
    ? { status: "done", imageUrl: mediaUrl }
    : { status: "done", videoUrl: mediaUrl };
}
