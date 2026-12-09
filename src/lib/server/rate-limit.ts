import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const dbPath =
  process.env.RATE_LIMIT_DB_PATH?.trim() ||
  join(process.env.DATA_DIR?.trim() || join(process.cwd(), "data"), "rate-limit.db");

mkdirSync(dirname(dbPath), { recursive: true });

const db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL");
db.exec(
  "CREATE TABLE IF NOT EXISTS daily (bucket TEXT NOT NULL, id TEXT NOT NULL, day TEXT NOT NULL, used INTEGER NOT NULL, PRIMARY KEY (bucket, id, day))",
);

const bump = db.prepare(
  "INSERT INTO daily (bucket, id, day, used) VALUES (?, ?, ?, 1) ON CONFLICT(bucket, id, day) DO UPDATE SET used = used + 1 RETURNING used",
);
const clear = db.prepare("DELETE FROM daily WHERE day <> ?");
const clearWindow = db.prepare("DELETE FROM daily WHERE bucket = ? AND id = ? AND day <> ?");
const used = db.prepare("SELECT used FROM daily WHERE bucket = ? AND id = ? AND day = ?");
let countedDay = "";

export function retryAfterSeconds(): number {
  const now = new Date();
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(1, Math.ceil((midnight - now.getTime()) / 1000));
}

function today(): string {
  const day = new Date().toISOString().slice(0, 10);
  if (day !== countedDay) {
    countedDay = day;
    clear.run(day);
  }
  return day;
}

function take(bucket: string, id: string, limit: number, day = today()): boolean {
  const row = bump.get(bucket, id, day) as { used: number } | undefined;
  return (row?.used ?? 1) <= limit;
}

export function takeDaily(bucket: string, id: string, limit: number): boolean {
  return take(bucket, id, limit);
}

export function takeWindow(bucket: string, id: string, limit: number, windowMs: number): boolean {
  const slot = `w${Math.floor(Date.now() / windowMs)}`;
  clearWindow.run(bucket, id, slot);
  return take(bucket, id, limit, slot);
}

function available(bucket: string, id: string, limit: number): boolean {
  const row = used.get(bucket, id, today()) as { used: number } | undefined;
  return (row?.used ?? 0) < limit;
}

export function dailyAvailable(bucket: string, id: string, limit: number): boolean {
  return available(bucket, id, limit);
}

export function siteAvailable(bucket: string, limit: number): boolean {
  return available(bucket, "site", limit);
}

export function takeSiteDaily(bucket: string, limit: number): boolean {
  return take(bucket, "site", limit);
}
