import { useEffect, useRef, useState } from "react";
import type { Clip, FalStatusResponse, FalSubmitRequest, FalSubmitResponse } from "@/lib/contract";
import { clipFromFile, saveClip } from "@/lib/library";

export type ActivePhase = "submitting" | "queued" | "running" | "saving";

export type Job =
  | { phase: "idle" }
  | { phase: ActivePhase }
  | { phase: "done"; clip: Clip }
  | { phase: "failed"; error: string };

export type Meta = { prompt: string; modelLabel: string };

const POLL_MS = 2000;

export function isActive(job: Job): job is { phase: ActivePhase } {
  return (
    job.phase === "submitting" || job.phase === "queued" || job.phase === "running" || job.phase === "saving"
  );
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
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
    const parsed = JSON.parse(body) as { error?: string };
    return parsed.error ?? body;
  } catch {
    return body || response.statusText;
  }
}

function fileName(prompt: string, mime: string): string {
  const slug = prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 40)
    .replace(/^-|-$/g, "");
  return `${slug || "generation"}.${mime.split("/")[1] ?? "mp4"}`;
}

export function useGeneration() {
  const [job, setJob] = useState<Job>({ phase: "idle" });
  const control = useRef<AbortController | null>(null);

  useEffect(() => () => control.current?.abort(), []);

  async function start(request: FalSubmitRequest, falKey: string, meta: Meta) {
    control.current?.abort();
    const abort = new AbortController();
    control.current = abort;
    const headers: Record<string, string> = falKey ? { "x-fal-key": falKey } : {};
    try {
      setJob({ phase: "submitting" });
      const submit = await fetch("/api/fal", {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify(request),
        signal: abort.signal,
      });
      if (!submit.ok) throw new Error(await errorText(submit));
      const { requestId } = (await submit.json()) as FalSubmitResponse;
      const query = new URLSearchParams({ modelId: request.modelId, requestId });
      for (;;) {
        await wait(POLL_MS, abort.signal);
        const response = await fetch(`/api/fal?${query}`, { headers, signal: abort.signal });
        if (!response.ok) throw new Error(await errorText(response));
        const status = (await response.json()) as FalStatusResponse;
        if (status.status === "failed") throw new Error(status.error ?? "The model could not make this.");
        if (status.status !== "done") {
          setJob({ phase: status.status });
          continue;
        }
        const source = status.videoUrl ?? status.imageUrl;
        if (!source) throw new Error("The model returned no file.");
        setJob({ phase: "saving" });
        const download = await fetch(source, { signal: abort.signal });
        if (!download.ok) throw new Error("The finished file could not be downloaded.");
        const blob = await download.blob();
        const file = new File([blob], fileName(meta.prompt, blob.type), { type: blob.type });
        const clip: Clip = {
          ...(await clipFromFile(file, "generated")),
          prompt: meta.prompt,
          model: meta.modelLabel,
        };
        await saveClip(clip);
        setJob({ phase: "done", clip });
        return;
      }
    } catch (error) {
      if (abort.signal.aborted) return;
      setJob({ phase: "failed", error: error instanceof Error ? error.message : String(error) });
    }
  }

  function cancel() {
    control.current?.abort();
    setJob({ phase: "idle" });
  }

  return { job, start, cancel };
}

export function useElapsed(active: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) {
      setSeconds(0);
      return;
    }
    const began = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return seconds;
}
