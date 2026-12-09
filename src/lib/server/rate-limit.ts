import { mkdirSync } from "node:fs";
import { isIP } from "node:net";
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
const add = db.prepare(
  "INSERT INTO daily (bucket, id, day, used) SELECT ?, 'site', ?, ? WHERE ? <= ? ON CONFLICT(bucket, id, day) DO UPDATE SET used = used + excluded.used WHERE used + excluded.used <= ? RETURNING used",
);
const clear = db.prepare("DELETE FROM daily WHERE day <> ?");
const used = db.prepare("SELECT used FROM daily WHERE bucket = ? AND id = ? AND day = ?");
const count = db.prepare("SELECT COUNT(*) AS n FROM daily");
const MAX_ROWS = 200_000;
let countedDay = "";

function headerIp(req: Request): string | null {
  const direct = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-real-ip");
  if (direct && isIP(direct)) {
    return direct;
  }
  const forwarded = req.headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  for (let index = (forwarded?.length ?? 0) - 1; index >= 0; index--) {
    const value = forwarded?.[index];
    if (value && isIP(value)) {
      return value;
    }
  }
  return null;
}

function ipv6Prefix(ip: string): string {
  const [head = "", tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const gap = ip.includes("::") ? Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0") : [];
  const groups = [...left, ...gap, ...right].slice(0, 4);
  return `${groups.map((group) => Number.parseInt(group, 16).toString(16)).join(":")}::/64`;
}

export function visitorIp(req: Request): string {
  const ip = headerIp(req)?.replace(/%.*$/, "");
  if (!ip) {
    return "unknown";
  }
  if (!ip.includes(":")) {
    return ip;
  }
  if (ip.includes(".")) {
    return ip.slice(ip.lastIndexOf(":") + 1);
  }
  return ipv6Prefix(ip);
}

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

function take(bucket: string, id: string, limit: number): boolean {
  const day = today();
  const existing = used.get(bucket, id, day) as { used: number } | undefined;
  if (!existing && id !== "site") {
    const { n } = count.get() as { n: number };
    if (n >= MAX_ROWS) {
      return false;
    }
  }
  const row = bump.get(bucket, id, day) as { used: number } | undefined;
  return (row?.used ?? 1) <= limit;
}

export function takeDaily(bucket: string, id: string, limit: number): boolean {
  return take(bucket, id, limit);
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

export function spendSiteDaily(bucket: string, amount: number, limit: number): boolean {
  return add.get(bucket, today(), amount, amount, limit, limit) !== undefined;
}
