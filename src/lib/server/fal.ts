import { randomInt } from "node:crypto";

import type {
  FalStatusResponse,
  FalSubmitRequest,
  FalSubmitResponse,
  GenInput,
  GenModel,
  JsonObject,
} from "@/lib/contract";
import { falInput, MODELS } from "@/lib/models";

import { fetchJson, HttpError, UpstreamError } from "./http";

interface QueueSubmit {
  request_id: string;
  response_url: string;
  status_url: string;
  cancel_url: string;
  queue_position: number;
}

type QueueStatus =
  | { status: "IN_QUEUE"; request_id: string; response_url: string; queue_position: number }
  | { status: "IN_PROGRESS"; request_id: string; response_url: string }
  | { status: "COMPLETED"; request_id: string; response_url: string; error?: string; error_type?: string };

export interface VideoOutput {
  video: { url: string };
}

export interface ImageOutput {
  images: { url: string; width: number; height: number; content_type: string }[];
}

const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^[\x21-\x7e]{1,512}$/;
const TIMEOUT_MS = 30_000;
const POLL_MS = 1000;
const RUN_MS = 600_000;

const baseUrl = () => process.env.FAL_BASE_URL ?? "https://queue.fal.run";

function findModel(modelId: string): GenModel {
  const model = MODELS.find((entry) => entry.id === modelId);
  if (!model) {
    throw new HttpError(400, "Unknown model.");
  }
  return model;
}

export function falKey(req: Request): string {
  const key = req.headers.get("x-fal-key");
  if (!key) {
    throw new HttpError(401, "Paste your fal.ai key to generate. It is sent in the x-fal-key header.");
  }
  if (!KEY.test(key)) {
    throw new HttpError(400, "The fal.ai key is not valid.");
  }
  return key;
}

async function submit(model: GenModel, input: GenInput, key: string, seed?: number): Promise<string> {
  const body = falInput(model, input);
  const reply = await fetchJson<QueueSubmit>(
    `${baseUrl()}/${model.endpoint}`,
    {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Key ${key}` },
      body: JSON.stringify(seed === undefined ? body : { ...body, seed }),
    },
    TIMEOUT_MS,
  );
  return reply.request_id;
}

export async function falSubmit(req: FalSubmitRequest, key: string): Promise<FalSubmitResponse> {
  const model = findModel(req.modelId);
  const n = req.variations ?? 1;
  if (!Number.isInteger(n) || n < 1 || n > 4) {
    throw new HttpError(400, "variations must be a whole number from 1 to 4.");
  }
  if (n === 1) {
    return { requestId: await submit(model, req.input, key) };
  }
  const seeds = new Set<number>();
  while (seeds.size < n) {
    seeds.add(randomInt(2 ** 32));
  }
  const settled = await Promise.allSettled(
    [...seeds].map(async (seed) => await submit(model, req.input, key, seed)),
  );
  const requestIds = settled.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  if (!requestIds.length) {
    throw new HttpError(502, "fal.ai did not accept any variation.");
  }
  return {
    requestId: requestIds[0] as string,
    requestIds,
    ...(requestIds.length < n ? { failed: n - requestIds.length } : {}),
  };
}

async function output(model: GenModel, url: string, init: RequestInit): Promise<FalStatusResponse> {
  if (model.kind === "text-to-image") {
    const { images } = await fetchJson<ImageOutput>(url, init, TIMEOUT_MS);
    const image = images[0];
    if (!image) {
      throw new UpstreamError(502, "fal.ai finished without an image.");
    }
    return { status: "done", imageUrl: image.url };
  }
  const { video } = await fetchJson<VideoOutput>(url, init, TIMEOUT_MS);
  if (!video?.url) {
    throw new UpstreamError(502, "fal.ai finished without a video.");
  }
  return { status: "done", videoUrl: video.url };
}

function requestUrl(endpoint: string, requestId: string): string {
  if (!REQUEST_ID.test(requestId)) {
    throw new HttpError(400, "requestId must be a fal request UUID.");
  }
  const app = endpoint.split("/").slice(0, 2).join("/");
  return `${baseUrl()}/${app}/requests/${requestId}`;
}

export async function falRun<T>(
  endpoint: string,
  input: JsonObject,
  key: string,
  signal: AbortSignal,
): Promise<T> {
  const call = (init: RequestInit = {}) => ({
    ...init,
    headers: { ...init.headers, authorization: `Key ${key}` },
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
  });
  const { request_id } = await fetchJson<QueueSubmit>(
    `${baseUrl()}/${endpoint}`,
    call({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) }),
  );
  const url = requestUrl(endpoint, request_id);
  const deadline = Date.now() + RUN_MS;
  while (Date.now() < deadline) {
    const queue = await fetchJson<QueueStatus>(`${url}/status`, call());
    if (queue.status === "COMPLETED") {
      if (queue.error) {
        throw new UpstreamError(502, `fal.ai ${endpoint} failed: ${queue.error}`);
      }
      return await fetchJson<T>(url, call());
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new UpstreamError(504, `fal.ai ${endpoint} did not finish in ${RUN_MS / 60_000} minutes.`);
}

export async function falCancel(
  modelId: string,
  requestId: string,
  key: string,
): Promise<{ status: string }> {
  const url = `${requestUrl(findModel(modelId).endpoint, requestId)}/cancel`;
  return await fetchJson<{ status: string }>(
    url,
    { method: "PUT", headers: { authorization: `Key ${key}` } },
    TIMEOUT_MS,
  );
}

export async function falStatus(modelId: string, requestId: string, key: string): Promise<FalStatusResponse> {
  const model = findModel(modelId);
  const url = requestUrl(model.endpoint, requestId);
  const init = { headers: { authorization: `Key ${key}` } };
  const queue = await fetchJson<QueueStatus>(`${url}/status`, init, TIMEOUT_MS);
  if (queue.status === "IN_QUEUE") {
    return { status: "queued" };
  }
  if (queue.status === "IN_PROGRESS") {
    return { status: "running" };
  }
  if (queue.error) {
    return { status: "failed", error: queue.error };
  }
  return await output(model, url, init).catch((error: UpstreamError) => {
    if (error.status < 500) {
      return { status: "failed", error: error.message };
    }
    throw error;
  });
}
