import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const dbPath =
  process.env.APP_DB_PATH?.trim() ||
  join(process.env.DATA_DIR?.trim() || join(process.cwd(), "data"), "fieldcut.db");

mkdirSync(dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS provider_key (user_id TEXT NOT NULL, provider TEXT NOT NULL, kek_id TEXT NOT NULL, dek TEXT NOT NULL, secret TEXT NOT NULL, last4 TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (user_id, provider));
CREATE TABLE IF NOT EXISTS account (user_id TEXT PRIMARY KEY, daily_cap INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS spend (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, detail TEXT NOT NULL, reserved INTEGER NOT NULL, actual INTEGER, status TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS spend_user_day ON spend (user_id, day);
CREATE TABLE IF NOT EXISTS project (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL, source TEXT NOT NULL DEFAULT '{}');
CREATE INDEX IF NOT EXISTS project_user ON project (user_id);
CREATE TABLE IF NOT EXISTS project_event (project TEXT NOT NULL, seq INTEGER NOT NULL, actor TEXT NOT NULL, tool TEXT NOT NULL, args TEXT NOT NULL, summary TEXT NOT NULL, revision INTEGER, created_at TEXT NOT NULL, PRIMARY KEY (project, seq));
CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, type TEXT NOT NULL, bytes INTEGER NOT NULL, origin TEXT NOT NULL, model TEXT, prompt TEXT, job TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS media_user ON media (user_id, created_at);
CREATE TABLE IF NOT EXISTS gen_job (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, model TEXT NOT NULL, prompt TEXT NOT NULL, requests TEXT NOT NULL, created_at TEXT NOT NULL);
`);

export function transaction<T>(run: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = run();
    db.exec("COMMIT");
    return value;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
