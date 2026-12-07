import { HttpError } from "./http";

const TTL_MS = 60 * 60 * 1000;
const MAX_ENTRIES = 5000;
const KEY = /^[A-Za-z0-9_-]{8,128}$/;

interface Entry {
  at: number;
  value: Promise<unknown>;
}

const entries = new Map<string, Entry>();

export function idempotencyKey(req: Request): string | null {
  const value = req.headers.get("idempotency-key");
  if (value === null) {
    return null;
  }
  if (!KEY.test(value)) {
    throw new HttpError(400, "Idempotency-Key must be 8 to 128 letters, numbers, underscores or hyphens.");
  }
  return value;
}

export async function remember<T>(key: string, run: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const found = entries.get(key);
  if (found && now - found.at <= TTL_MS) {
    return (await found.value) as T;
  }
  if (entries.size >= MAX_ENTRIES) {
    for (const [oldKey, entry] of entries) {
      if (now - entry.at > TTL_MS) {
        entries.delete(oldKey);
      }
    }
    if (entries.size >= MAX_ENTRIES) {
      const oldest = entries.keys().next().value;
      if (oldest) {
        entries.delete(oldest);
      }
    }
  }
  const value = run();
  entries.set(key, { at: now, value });
  try {
    return await value;
  } catch (error) {
    entries.delete(key);
    throw error;
  }
}
