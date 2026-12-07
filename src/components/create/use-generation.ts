import { del, entries, set } from "idb-keyval";

import type { Clip, FalStatusResponse, FalSubmitRequest, FalSubmitResponse } from "@/lib/contract";
import { clipFromFile, listClips, removeClip, saveClip } from "@/lib/library";
import { createStore, useClock } from "@/lib/store";

import { toast } from "../shell/toasts";
import { plainError } from "./fal-error";

export type JobPhase = "submitting" | "queued" | "running" | "saving" | "done" | "failed";

export interface Job {
  id: string;
  request: FalSubmitRequest;
  modelLabel: string;
  startedAt: number;
  phase: JobPhase;
  requestId?: string;
  submitKey?: string;
  error?: string;
}

export const FAL_KEY = "fieldcut.falKey";
const POLL_MS = 2000;
const DEADLINE_MS = 10 * 60 * 1000;
const SAVED = "job:";

export const jobs = createStore<Job[]>([]);
export const library = createStore<Clip[] | null>(null);
export const finished = new Set<string>();
const controls = new Map<string, AbortController>();

if (typeof window !== "undefined") {
  listClips().then((clips) => {
    library.set(clips);
  });
}

export function addClip(clip: Clip) {
  library.set((list) => [clip, ...(list ?? []).filter((entry) => entry.id !== clip.id)]);
}

export async function deleteClip(id: string) {
  await removeClip(id);
  library.set((list) => list?.filter((clip) => clip.id !== id) ?? null);
}

export function isActive(job: Job): boolean {
  return job.phase !== "done" && job.phase !== "failed";
}

function patch(id: string, change: Partial<Job>) {
  jobs.set((list) => list.map((job) => (job.id === id ? { ...job, ...change } : job)));
  const job = jobs.get().find((entry) => entry.id === id);
  if (job) {
    set(SAVED + id, job);
  }
}

function drop(id: string) {
  jobs.set((list) => list.filter((job) => job.id !== id));
  del(SAVED + id);
}

async function wait(ms: number, signal: AbortSignal): Promise<void> {
  return await new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

async function errorText(response: Response): Promise<string> {
  const body = await response.text();
  try {
    const parsed: { error?: string } = JSON.parse(body);
    return parsed.error ?? body;
  } catch {
    return body || response.statusText;
  }
}

function fileName(prompt: string, mime: string): string {
  const slug = prompt
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replaceAll(/^-|-$/g, "");
  return `${slug || "generation"}.${mime.split("/")[1] ?? "mp4"}`;
}

async function run(job: Job) {
  const abort = new AbortController();
  controls.set(job.id, abort);
  const falKey = localStorage.getItem(FAL_KEY) ?? "";
  const headers: Record<string, string> = falKey ? { "x-fal-key": falKey } : {};
  const { request } = job;
  try {
    let { requestId } = job;
    if (!requestId) {
      const submit = await fetch("/api/fal", {
        method: "POST",
        headers: {
          ...headers,
          "content-type": "application/json",
          "idempotency-key": job.submitKey ?? job.id,
        },
        body: JSON.stringify(request),
        signal: abort.signal,
      });
      if (!submit.ok) {
        throw new Error(await errorText(submit));
      }
      const submitted: FalSubmitResponse = await submit.json();
      requestId = submitted.requestId;
      patch(job.id, { phase: "queued", requestId });
    }
    const query = new URLSearchParams({ modelId: request.modelId, requestId });
    for (;;) {
      await wait(POLL_MS, abort.signal);
      abort.signal.throwIfAborted();
      const response = await fetch(`/api/fal?${query}`, { headers, signal: abort.signal });
      if (!response.ok) {
        throw new Error(await errorText(response));
      }
      const status: FalStatusResponse = await response.json();
      if (status.status === "failed") {
        throw new Error(status.error ?? "The model could not make this.");
      }
      if (status.status !== "done") {
        if (Date.now() - job.startedAt > DEADLINE_MS) {
          throw new Error("The model did not finish in time. Retry to send it again.");
        }
        patch(job.id, { phase: status.status });
        continue;
      }
      const source = status.videoUrl ?? status.imageUrl;
      if (!source) {
        throw new Error("The model finished but made no file.");
      }
      patch(job.id, { phase: "saving" });
      const download = await fetch(source, { signal: abort.signal });
      if (!download.ok) {
        throw new Error("The file was ready but could not be downloaded. Try again.");
      }
      const blob = await download.blob();
      const file = new File([blob], fileName(request.input.prompt, blob.type), { type: blob.type });
      const clip: Clip = {
        ...(await clipFromFile(file, "generated")),
        id: job.id,
        prompt: request.input.prompt,
        model: job.modelLabel,
      };
      await saveClip(clip);
      finished.add(clip.id);
      addClip(clip);
      drop(job.id);
      const video = blob.type.startsWith("video/");
      toast({
        tone: "ok",
        text: video ? "Your video is ready" : "Your image is ready",
        action: { label: video ? "Edit" : "Open", href: video ? `/edit?clip=${clip.id}` : "/library" },
      });
      return;
    }
  } catch (error) {
    if (abort.signal.aborted) {
      return;
    }
    const message = plainError(error instanceof Error ? error.message : String(error));
    patch(job.id, { phase: "failed", error: message });
    toast({
      tone: "error",
      text: message,
      action: {
        label: "Retry",
        run: () => {
          retryJob(job.id);
        },
      },
    });
  } finally {
    controls.delete(job.id);
  }
}

export function startJob(request: FalSubmitRequest, modelLabel: string) {
  const job: Job = {
    id: crypto.randomUUID(),
    request,
    modelLabel,
    startedAt: Date.now(),
    phase: "submitting",
    submitKey: crypto.randomUUID(),
  };
  jobs.set((list) => [job, ...list]);
  set(SAVED + job.id, job);
  run(job);
}

export function retryJob(id: string) {
  const job = jobs.get().find((entry) => entry.id === id);
  if (!job) {
    return;
  }
  const next: Job = {
    ...job,
    phase: "submitting",
    error: undefined,
    requestId: undefined,
    submitKey: job.requestId === undefined ? (job.submitKey ?? crypto.randomUUID()) : crypto.randomUUID(),
    startedAt: Date.now(),
  };
  patch(id, next);
  run(next);
}

export function dismissJob(id: string) {
  const job = jobs.get().find((entry) => entry.id === id);
  if (job?.requestId && isActive(job)) {
    const query = new URLSearchParams({ modelId: job.request.modelId, requestId: job.requestId });
    fetch(`/api/fal?${query}`, {
      method: "PUT",
      headers: { "x-fal-key": localStorage.getItem(FAL_KEY) ?? "" },
    }).catch(() => {});
  }
  controls.get(id)?.abort();
  drop(id);
}

async function resumeJobs() {
  const saved = (await entries<IDBValidKey, Job>())
    .filter(([key]) => String(key).startsWith(SAVED))
    .map(([, job]) => job)
    .sort((a, b) => b.startedAt - a.startedAt);
  jobs.set((list) => [...list, ...saved.filter((job) => !list.some((entry) => entry.id === job.id))]);
  for (const job of saved) {
    if (!isActive(job)) {
      continue;
    }
    if (job.requestId) {
      run(job);
    } else {
      patch(job.id, {
        phase: "failed",
        error: "The page closed before this request was sent. Retry to send it.",
      });
    }
  }
}

if (typeof window !== "undefined") {
  resumeJobs();
}

export function useElapsed(since: number, active: boolean): number {
  return Math.max(0, Math.floor((useClock(1000, active) - since) / 1000));
}
