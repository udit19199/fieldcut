import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { db } from "./db";
import { HttpError } from "./http";
import { serial } from "./serial";

export type MediaKind = "image" | "video" | "audio";
export type MediaRow = {
  id: string;
  kind: MediaKind;
  type: string;
  bytes: number;
  origin: "generated" | "imported" | "story" | "export";
  model: string | null;
  prompt: string | null;
  job: string | null;
  created_at: string;
};

const QUOTA_BYTES = 2_000_000_000;
export const MEDIA_ID = /^[A-Za-z0-9_-]{43}$/;
export const MEDIA_TYPES =
  /^(image\/(png|jpeg|jpg|gif|webp|avif)|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp4|aac|wav|x-wav|wave|ogg|webm))$/;
export const FETCH_LIMITS = { maxBytes: 200_000_000, types: MEDIA_TYPES, timeoutMs: 120_000 };

const insert = db.prepare(
  "INSERT INTO media (id, user_id, kind, type, bytes, origin, model, prompt, job, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
);
const one = db.prepare(
  "SELECT id, kind, type, bytes, origin, model, prompt, job, created_at FROM media WHERE id = ? AND user_id = ?",
);
const typeOf = db.prepare("SELECT type FROM media WHERE id = ?");
const page = db.prepare(
  "SELECT id, kind, type, bytes, origin, model, prompt, job, created_at FROM media WHERE user_id = ? AND (? IS NULL OR kind = ?) AND created_at < ? ORDER BY created_at DESC LIMIT ?",
);
const used = db.prepare("SELECT COALESCE(SUM(bytes), 0) AS bytes FROM media WHERE user_id = ?");
const remove = db.prepare("DELETE FROM media WHERE id = ? AND user_id = ?");
const exportsOf = db.prepare("SELECT id FROM media WHERE user_id = ? AND job = ? AND origin = 'export'");

const filePath = (id: string) =>
  join(process.env.DATA_DIR?.trim() || join(process.cwd(), "data"), "media", id);

export const kindOf = (type: string): MediaKind | null =>
  !MEDIA_TYPES.test(type)
    ? null
    : type.startsWith("image/")
      ? "image"
      : type.startsWith("video/")
        ? "video"
        : type.startsWith("audio/")
          ? "audio"
          : null;

export const addMedia = (
  userId: string,
  bytes: Buffer,
  type: string,
  meta: { origin: MediaRow["origin"]; model?: string; prompt?: string; job?: string },
): Promise<MediaRow> =>
  serial(`media:${userId}`, async () => {
    const kind = kindOf(type);
    if (!kind) {
      throw new HttpError(400, `${type || "That file"} is not an image, video or audio file.`);
    }
    if ((used.get(userId) as { bytes: number }).bytes + bytes.length > QUOTA_BYTES) {
      throw new HttpError(413, "This account's media library is full (2 GB). Delete some media first.");
    }
    const id = randomBytes(32).toString("base64url");
    await mkdir(join(filePath(id), ".."), { recursive: true });
    await writeFile(filePath(id), bytes);
    const row: MediaRow = {
      id,
      kind,
      type,
      bytes: bytes.length,
      origin: meta.origin,
      model: meta.model ?? null,
      prompt: meta.prompt?.slice(0, 2000) ?? null,
      job: meta.job ?? null,
      created_at: new Date().toISOString(),
    };
    insert.run(id, userId, kind, type, row.bytes, row.origin, row.model, row.prompt, row.job, row.created_at);
    return row;
  });

export function getMedia(userId: string, id: string): MediaRow {
  const row = one.get(id, userId) as MediaRow | undefined;
  if (!row) {
    throw new HttpError(404, "No media with that id on this account. Call list_media for ids.");
  }
  return row;
}

export const listMedia = (
  userId: string,
  kind: MediaKind | null,
  before: string | null,
  limit: number,
): MediaRow[] => page.all(userId, kind, kind, before ?? "9999", limit) as MediaRow[];

export async function mediaBytes(userId: string, id: string): Promise<{ row: MediaRow; bytes: Buffer }> {
  const row = getMedia(userId, id);
  return { row, bytes: await readFile(filePath(id)) };
}

export async function publicMedia(id: string): Promise<{ type: string; bytes: Buffer } | null> {
  const row = MEDIA_ID.test(id) ? (typeOf.get(id) as { type: string } | undefined) : undefined;
  const bytes = row ? await readFile(filePath(id)).catch(() => null) : null;
  return row && bytes ? { type: row.type, bytes } : null;
}

export async function deleteMedia(userId: string, id: string): Promise<void> {
  getMedia(userId, id);
  remove.run(id, userId);
  await rm(filePath(id), { force: true });
}

export async function deleteExports(userId: string, project: string): Promise<void> {
  for (const { id } of exportsOf.all(userId, project) as { id: string }[]) {
    await deleteMedia(userId, id);
  }
}

export const mediaUrl = (origin: string, id: string) => `${origin}/api/media/${id}`;
