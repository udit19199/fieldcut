import { randomUUID } from "node:crypto";

import type { GenInput, JsonObject } from "@/lib/contract";

import { db } from "./db";
import { accountFalKey, falCancel, falStatus } from "./fal";
import { generate } from "./generate";
import { HttpError } from "./http";
import { addMedia, MEDIA_TYPES } from "./media";
import { safeFetch } from "./net";
import { serial } from "./serial";

type Request = {
  id: string;
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  media?: string;
  error?: string;
};
type Row = {
  id: string;
  user_id: string;
  model: string;
  prompt: string;
  requests: string;
  created_at: string;
};

const RESULT_LIMITS = { maxBytes: 200_000_000, types: MEDIA_TYPES, timeoutMs: 120_000 };
const TERMINAL = new Set(["done", "failed", "cancelled"]);

const insert = db.prepare(
  "INSERT INTO gen_job (id, user_id, model, prompt, requests, created_at) VALUES (?, ?, ?, ?, ?, ?)",
);
const select = db.prepare("SELECT * FROM gen_job WHERE id = ? AND user_id = ?");
const update = db.prepare("UPDATE gen_job SET requests = ? WHERE id = ?");

export const isGenJob = (id: string) => id.startsWith("gen-");

export async function startGeneration(
  userId: string,
  modelId: string,
  input: GenInput,
  variations: number,
): Promise<string> {
  const reply = await generate(userId, { modelId, input, variations });
  const id = `gen-${randomUUID()}`;
  const requests: Request[] = (reply.requestIds ?? [reply.requestId]).map((request) => ({
    id: request,
    status: "queued",
  }));
  insert.run(id, userId, modelId, input.prompt, JSON.stringify(requests), new Date().toISOString());
  return id;
}

function jobOf(userId: string, id: string): Row & { list: Request[] } {
  const row = select.get(id, userId) as Row | undefined;
  if (!row) {
    throw new HttpError(404, `No job ${id} on this account.`);
  }
  return { ...row, list: JSON.parse(row.requests) as Request[] };
}

async function advance(userId: string, row: Row & { list: Request[] }): Promise<void> {
  const key = accountFalKey(userId);
  const list = await Promise.all(
    row.list.map(async (request): Promise<Request> => {
      if (TERMINAL.has(request.status)) {
        return request;
      }
      const status = await falStatus(row.model, request.id, key);
      const url = status.videoUrl ?? status.imageUrl;
      if (status.status === "done" && url) {
        const { bytes, type } = await safeFetch(url, RESULT_LIMITS);
        const media = await addMedia(userId, bytes, type, {
          origin: "generated",
          model: row.model,
          prompt: row.prompt,
          job: row.id,
        });
        return { id: request.id, status: "done", media: media.id };
      }
      return status.status === "failed"
        ? { id: request.id, status: "failed", error: status.error ?? "fal.ai failed." }
        : { id: request.id, status: status.status === "done" ? "failed" : status.status };
    }),
  );
  row.list = list;
  update.run(JSON.stringify(list), row.id);
}

function view(row: Row & { list: Request[] }, mediaUrl: (id: string) => string): JsonObject {
  const done = row.list.filter((request) => TERMINAL.has(request.status));
  const media = row.list.flatMap((request) =>
    request.media ? [{ media: request.media, url: mediaUrl(request.media) }] : [],
  );
  const errors = row.list.flatMap((request) => (request.error ? [request.error] : []));
  const terminal = done.length === row.list.length;
  return {
    job_id: row.id,
    kind: "generate",
    status: !terminal
      ? row.list.some((r) => r.status === "running")
        ? "running"
        : "queued"
      : media.length
        ? "completed"
        : row.list.every((r) => r.status === "cancelled")
          ? "cancelled"
          : "failed",
    progress: done.length / row.list.length,
    ...(media.length ? { result: { media, model: row.model } } : {}),
    ...(errors.length && terminal && !media.length ? { error: errors.join("; ") } : {}),
  };
}

export async function waitGeneration(
  userId: string,
  ids: string[],
  timeoutS: number,
  mediaUrl: (id: string) => string,
): Promise<JsonObject> {
  const deadline = Date.now() + timeoutS * 1000;
  for (;;) {
    const rows: (Row & { list: Request[] })[] = [];
    for (const id of ids) {
      rows.push(
        await serial(`job:${id}`, async () => {
          const row = jobOf(userId, id);
          await advance(userId, row);
          return row;
        }),
      );
    }
    const jobs = rows.map((row) => view(row, mediaUrl));
    const allTerminal = jobs.every((job) => job.status !== "queued" && job.status !== "running");
    if (allTerminal || Date.now() >= deadline) {
      return { jobs, all_terminal: allTerminal, poll_after_seconds: allTerminal ? 0 : 5 };
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

export async function cancelGeneration(
  userId: string,
  id: string,
  mediaUrl: (id: string) => string,
): Promise<JsonObject> {
  return await serial(`job:${id}`, async () => await cancel(userId, id, mediaUrl));
}

async function cancel(userId: string, id: string, mediaUrl: (id: string) => string): Promise<JsonObject> {
  const row = jobOf(userId, id);
  const key = accountFalKey(userId);
  row.list = await Promise.all(
    row.list.map(async (request): Promise<Request> => {
      if (TERMINAL.has(request.status)) {
        return request;
      }
      return await falCancel(row.model, request.id, key).then(
        (): Request => ({ id: request.id, status: "cancelled" }),
        (): Request => request,
      );
    }),
  );
  update.run(JSON.stringify(row.list), row.id);
  return view(row, mediaUrl);
}
