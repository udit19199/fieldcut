import { FAL_KEY } from "@/components/create/use-generation";
import { fetchApi, postApi } from "./agent";
import type { Clip, FalStatusResponse, FalSubmitResponse, JsonObject } from "./contract";
import { clipFromFile, saveClip } from "./library";
import type { GenPlan, JobView } from "./mcp-tools";

type Job = JobView & { clip?: Clip; done: Promise<void> };

type Settle = { result: JsonObject; url?: string; clip?: Clip };

export type JobsWait = { jobs: JobView[]; all_terminal: boolean; poll_after_seconds: number };

const POLL_MS = 2000;
const GENERATION_LIMIT_MS = 900_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class Jobs {
  private jobs = new Map<string, Job>();

  start(kind: JobView["kind"], run: (progress: (done: number) => void) => Promise<Settle>): string {
    const job_id = `${kind}-${crypto.randomUUID().slice(0, 8)}`;
    const job: Job = { job_id, kind, status: "running", progress: 0, done: Promise.resolve() };
    job.done = run((done) => {
      job.progress = Math.round(done * 100) / 100;
    }).then(
      (settle) => {
        Object.assign(job, settle, { status: "completed", progress: 1 });
      },
      (error: Error) => {
        Object.assign(job, { status: "failed", error: error.message });
      },
    );
    this.jobs.set(job_id, job);
    return job_id;
  }

  clip(id: string): Clip | undefined {
    return this.jobs.get(id)?.clip;
  }

  view(id: string): JobView | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const { clip, done, ...view } = job;
    return view;
  }

  async wait(ids: string[], timeoutS: number): Promise<JobsWait> {
    const known = ids.flatMap((id) => this.jobs.get(id)?.done ?? []);
    await Promise.race([Promise.all(known), sleep(timeoutS * 1000)]);
    const jobs = ids.map(
      (id): JobView =>
        this.view(id) ?? {
          job_id: id,
          kind: "export",
          status: "failed",
          progress: 0,
          error: "Unknown job id.",
        },
    );
    const all_terminal = jobs.every((job) => job.status === "completed" || job.status === "failed");
    return { jobs, all_terminal, poll_after_seconds: all_terminal ? 0 : 5 };
  }
}

export function falKey(): string {
  return localStorage.getItem(FAL_KEY) ?? "";
}

export async function generate(
  plan: GenPlan,
  key: string,
  progress: (done: number) => void,
): Promise<Settle> {
  const headers = { "x-fal-key": key };
  const { requestId } = await postApi<FalSubmitResponse>("/api/fal", plan.request, { headers });
  const query = new URLSearchParams({ modelId: plan.request.modelId, requestId });
  const deadline = Date.now() + GENERATION_LIMIT_MS;
  for (;;) {
    await sleep(POLL_MS);
    if (Date.now() > deadline) throw new Error("fal did not finish within 15 minutes.");
    const status = await fetchApi<FalStatusResponse>(`/api/fal?${query}`, { headers });
    if (status.status === "failed") throw new Error(status.error ?? "The model could not make this.");
    if (status.status !== "done") {
      progress(status.status === "running" ? 0.5 : 0.1);
      continue;
    }
    const url = status.videoUrl ?? status.imageUrl;
    if (!url) throw new Error("The model returned no file.");
    const blob = await (await fetch(url)).blob();
    const extension = blob.type.split("/")[1] ?? "mp4";
    const file = new File([blob], `generation-${requestId}.${extension}`, { type: blob.type });
    const clip: Clip = {
      ...(await clipFromFile(file, "generated")),
      prompt: plan.request.input.prompt,
      model: plan.model.label,
    };
    await saveClip(clip);
    return {
      url,
      clip,
      result: {
        model: plan.model.id,
        cost_usd: plan.costUsd,
        duration_s: clip.durationS,
        width: clip.width,
        height: clip.height,
        saved_to: "the visitor's Library",
      },
    };
  }
}
