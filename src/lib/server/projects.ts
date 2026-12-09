import { randomBytes } from "node:crypto";

import { db } from "./db";

const insert = db.prepare("INSERT INTO project (id, user_id, name, created_at) VALUES (?, ?, ?, ?)");
const owner = db.prepare("SELECT user_id FROM project WHERE id = ?");

export function addProject(userId: string, name: string): string {
  const id = randomBytes(32).toString("base64url");
  insert.run(id, userId, name.slice(0, 80), new Date().toISOString());
  return id;
}

export const ownsProject = (userId: string, id: string): boolean =>
  (owner.get(id) as { user_id: string } | undefined)?.user_id === userId;
