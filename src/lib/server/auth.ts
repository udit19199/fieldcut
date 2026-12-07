import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { betterAuth } from "better-auth";

import { HttpError } from "./http";

const dbPath =
  process.env.AUTH_DB_PATH?.trim() ||
  join(process.env.DATA_DIR?.trim() || join(process.cwd(), "data"), "auth.db");

mkdirSync(dirname(dbPath), { recursive: true });

export const auth = betterAuth({
  database: new DatabaseSync(dbPath),
  emailAndPassword: { enabled: true },
});

await (await auth.$context).runMigrations();

export async function requireSession(req: Request) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    throw new HttpError(401, "Sign in to continue.");
  }
  return session;
}
