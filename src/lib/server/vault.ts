import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { db, transaction } from "./db";
import { HttpError } from "./http";

export const PROVIDERS = ["fal", "opencode"] as const;
export type Provider = (typeof PROVIDERS)[number];
export type KeyView = { provider: Provider; last4: string; updated_at: string };

type Row = { user_id: string; provider: Provider; kek_id: string; dek: string; secret: string };

const UNREADABLE = "Your saved key can no longer be read. Save it again in Fieldcut settings.";
const SECRET = /^[\x21-\x7e]{8,512}$/;

const upsert = db.prepare(
  "INSERT INTO provider_key (user_id, provider, kek_id, dek, secret, last4, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, provider) DO UPDATE SET kek_id = excluded.kek_id, dek = excluded.dek, secret = excluded.secret, last4 = excluded.last4, updated_at = excluded.updated_at",
);
const select = db.prepare(
  "SELECT user_id, provider, kek_id, dek, secret FROM provider_key WHERE user_id = ? AND provider = ?",
);
const views = db.prepare(
  "SELECT provider, last4, updated_at FROM provider_key WHERE user_id = ? ORDER BY provider",
);
const remove = db.prepare("DELETE FROM provider_key WHERE user_id = ? AND provider = ?");
const all = db.prepare("SELECT user_id, provider, kek_id, dek, secret FROM provider_key");
const rewrap = db.prepare("UPDATE provider_key SET kek_id = ?, dek = ? WHERE user_id = ? AND provider = ?");

function masterKeys(): [string, Buffer][] {
  return (process.env.FIELDCUT_KEYS ?? "")
    .split(",")
    .filter((entry) => entry.trim())
    .map((entry) => {
      const [id, value] = entry.trim().split(":");
      const key = Buffer.from(value ?? "", "base64");
      if (!id || key.length !== 32) {
        throw new HttpError(
          503,
          "FIELDCUT_KEYS is misconfigured: each entry must be id:<base64 of 32 bytes>.",
        );
      }
      return [id, key];
    });
}

function currentKey(): [string, Buffer] {
  const [first] = masterKeys();
  if (!first) {
    throw new HttpError(503, "Key storage is not configured on this Fieldcut server.");
  }
  return first;
}

function masterKey(id: string): Buffer {
  const found = masterKeys().find(([entry]) => entry === id);
  if (!found) {
    throw new HttpError(503, UNREADABLE);
  }
  return found[1];
}

const context = (userId: string, provider: string, kekId = "") =>
  Buffer.from(`fieldcut:v1|${userId}|${provider}|${kekId}`);

function seal(key: Buffer, data: Buffer, aad: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(aad);
  const sealed = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString("base64");
}

function open(key: Buffer, sealed: string, aad: Buffer): Buffer {
  const bytes = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12))
    .setAAD(aad)
    .setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
}

export function saveKey(userId: string, provider: Provider, secret: string): KeyView {
  if (!SECRET.test(secret)) {
    throw new HttpError(400, "That does not look like an API key. Paste the whole key.");
  }
  const [kekId, kek] = currentKey();
  const dek = randomBytes(32);
  const view = { provider, last4: secret.slice(-4), updated_at: new Date().toISOString() };
  upsert.run(
    userId,
    provider,
    kekId,
    seal(kek, dek, context(userId, provider, kekId)),
    seal(dek, Buffer.from(secret), context(userId, provider)),
    view.last4,
    view.updated_at,
  );
  return view;
}

export function readKey(userId: string, provider: Provider): string | null {
  const row = select.get(userId, provider) as Row | undefined;
  if (!row) {
    return null;
  }
  const kek = masterKey(row.kek_id);
  try {
    const dek = open(kek, row.dek, context(row.user_id, row.provider, row.kek_id));
    return open(dek, row.secret, context(row.user_id, row.provider)).toString();
  } catch {
    throw new HttpError(503, UNREADABLE);
  }
}

export const listKeys = (userId: string): KeyView[] =>
  (views.all(userId) as KeyView[]).map((key) => ({ ...key }));

export const removeKey = (userId: string, provider: Provider): void => {
  remove.run(userId, provider);
};

export function rotateKeys(): { rewrapped: number; unreadable: number } {
  const [kekId, kek] = currentKey();
  const rows = (all.all() as Row[]).filter((row) => row.kek_id !== kekId);
  let unreadable = 0;
  transaction(() => {
    for (const row of rows) {
      try {
        const dek = open(masterKey(row.kek_id), row.dek, context(row.user_id, row.provider, row.kek_id));
        rewrap.run(
          kekId,
          seal(kek, dek, context(row.user_id, row.provider, kekId)),
          row.user_id,
          row.provider,
        );
      } catch {
        unreadable += 1;
      }
    }
  });
  return { rewrapped: rows.length - unreadable, unreadable };
}
