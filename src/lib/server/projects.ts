import { randomBytes } from "node:crypto";

import type { JsonObject } from "@/lib/contract";
import type { Replay } from "@/lib/studio";

import { db } from "./db";
import { HttpError } from "./http";

export type Source =
  | {
      kind: "story";
      title: string;
      voiceover: string;
      voice: string;
      shots: { caption: string; seconds: number; media: string }[];
      fal_cost_usd: number;
    }
  | { kind: "clip"; media: string }
  | { kind: "sample"; sample: "car-fragrance" }
  | { kind: "pending" };

export type ProjectEvent = {
  seq: number;
  actor: string;
  tool: string;
  args: JsonObject;
  summary: string;
  revision: number | null;
  created_at: string;
};

type Row = { id: string; name: string; created_at: string; source: string };

declare global {
  var projectWatchers: Map<string, Set<() => void>> | undefined;
}

globalThis.projectWatchers ??= new Map();
const watchers = globalThis.projectWatchers;

const REPLAYABLE = /^(edit_.+|command_batch|undo|apply_hook)$/;

const insert = db.prepare(
  "INSERT INTO project (id, user_id, name, created_at, source) VALUES (?, ?, ?, ?, ?)",
);
const owner = db.prepare("SELECT user_id FROM project WHERE id = ?");
const one = db.prepare("SELECT id, name, created_at, source FROM project WHERE id = ? AND user_id = ?");
const all = db.prepare(
  "SELECT p.id, p.name, p.created_at, MAX(e.created_at) AS active_at, MAX(e.revision) AS revision FROM project AS p LEFT JOIN project_event AS e ON e.project = p.id WHERE p.user_id = ? GROUP BY p.id ORDER BY COALESCE(MAX(e.created_at), p.created_at) DESC LIMIT 100",
);
const setSource = db.prepare("UPDATE project SET source = ? WHERE id = ?");
const rename = db.prepare("UPDATE project SET name = ? WHERE id = ? AND user_id = ?");
const removeEvents = db.prepare("DELETE FROM project_event WHERE project = ?");
const remove = db.prepare("DELETE FROM project WHERE id = ? AND user_id = ?");
const nextSeq = db.prepare("SELECT COALESCE(MAX(seq), 0) + 1 AS seq FROM project_event WHERE project = ?");
const addEvent = db.prepare(
  "INSERT INTO project_event (project, seq, actor, tool, args, summary, revision, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
);
const eventsAfter = db.prepare(
  "SELECT seq, actor, tool, args, summary, revision, created_at FROM project_event WHERE project = ? AND seq > ? ORDER BY seq LIMIT 500",
);

export function addProject(userId: string, name: string, source: Source): string {
  const id = randomBytes(32).toString("base64url");
  insert.run(id, userId, name.slice(0, 80), new Date().toISOString(), JSON.stringify(source));
  return id;
}

export const ownsProject = (userId: string, id: string): boolean =>
  (owner.get(id) as { user_id: string } | undefined)?.user_id === userId;

export function getProject(
  userId: string,
  id: string,
): { id: string; name: string; created_at: string; source: Source } {
  const row = one.get(id, userId) as Row | undefined;
  if (!row) {
    throw new HttpError(404, "No project with that id on this account. Call list_projects for ids.");
  }
  return { ...row, source: JSON.parse(row.source) as Source };
}

export const listProjects = (userId: string) =>
  all.all(userId) as {
    id: string;
    name: string;
    created_at: string;
    active_at: string | null;
    revision: number | null;
  }[];

export const saveSource = (id: string, source: Source): void => {
  setSource.run(JSON.stringify(source), id);
};

export function renameProject(userId: string, id: string, name: string): void {
  getProject(userId, id);
  rename.run(name.slice(0, 80), id, userId);
}

export function deleteProject(userId: string, id: string): void {
  getProject(userId, id);
  removeEvents.run(id);
  remove.run(id, userId);
}

export function recordEvent(project: string, event: Omit<ProjectEvent, "seq" | "created_at">): void {
  const { seq } = nextSeq.get(project) as { seq: number };
  addEvent.run(
    project,
    seq,
    event.actor,
    event.tool,
    JSON.stringify(event.args),
    event.summary.slice(0, 300),
    event.revision,
    new Date().toISOString(),
  );
  for (const listener of watchers.get(project) ?? []) listener();
}

export function watchProject(project: string, listener: () => void): () => void {
  const set = watchers.get(project) ?? new Set<() => void>();
  set.add(listener);
  watchers.set(project, set);
  return () => {
    set.delete(listener);
    if (set.size === 0) watchers.delete(project);
  };
}

export const projectEvents = (project: string, after = 0): ProjectEvent[] =>
  (eventsAfter.all(project, after) as (Omit<ProjectEvent, "args"> & { args: string })[]).map((row) => ({
    ...row,
    args: JSON.parse(row.args) as JsonObject,
  }));

export function replaySteps(project: string): Replay[] {
  const steps: Replay[] = [];
  let after = 0;
  for (let batch = projectEvents(project); batch.length > 0; batch = projectEvents(project, after)) {
    for (const event of batch) {
      after = event.seq;
      if (REPLAYABLE.test(event.tool) && event.revision !== null) {
        const { expected_revision: _, ...args } = event.args;
        steps.push({ tool: event.tool, args });
      }
    }
  }
  return steps;
}
