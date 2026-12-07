import type { JsonObject } from "../contract";
import type { JobView } from "../mcp-tools";

type Job = JobView & { done: Promise<void> };

type Settle = { result: JsonObject };

export type JobsWait = { jobs: JobView[]; all_terminal: boolean; poll_after_seconds: number };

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

  view(id: string): JobView | undefined {
    const job = this.jobs.get(id);
    if (!job) {
      return undefined;
    }
    const { done, ...view } = job;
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
