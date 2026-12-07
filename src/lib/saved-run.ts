import { get, set } from "idb-keyval";

import type { HookVariant } from "@/lib/contract";
import type { LabResult } from "@/lib/hooklab";

type SavedVariant = Pick<HookVariant, "id" | "label" | "idea" | "hook" | "status" | "rank" | "standing"> & {
  video: Blob | null;
  poster: Blob | null;
  project: Uint8Array | null;
};

type SavedRun = Omit<RestoredRun, "variants"> & { variants: SavedVariant[] };

export interface RestoredRun {
  savedAt: number;
  rankedBy: LabResult["rankedBy"];
  rationale: string | null;
  variants: HookVariant[];
}

type Projects = Map<string, Uint8Array>;

const key = (clipId: string) => `hooklab:${clipId}`;

let shown: string[] = [];

async function blobOf(url: string | null): Promise<Blob | null> {
  if (!url) {
    return null;
  }
  return await (await fetch(url)).blob();
}

function cut(variant: { status: HookVariant["status"] }): boolean {
  return variant.status === "ready" || variant.status === "ranked";
}

export async function saveRun(
  clipId: string,
  result: LabResult,
  projects: Projects,
): Promise<RestoredRun | null> {
  if (result.variants.some(cut)) {
    await keep(clipId, result, projects);
  }
  return await readRun(clipId, projects);
}

async function keep(clipId: string, result: LabResult, projects: Projects): Promise<void> {
  const variants = await Promise.all(
    result.variants.map(async ({ id, label, idea, hook, status, rank, standing, videoUrl, posterUrl }) => ({
      id,
      label,
      idea,
      hook,
      status,
      rank,
      standing,
      video: await blobOf(videoUrl),
      poster: await blobOf(posterUrl),
      project: projects.get(id) ?? null,
    })),
  );
  await set(key(clipId), {
    savedAt: Date.now(),
    rankedBy: result.rankedBy,
    rationale: result.rationale,
    variants,
  } satisfies SavedRun);
}

export async function readRun(clipId: string, projects: Projects): Promise<RestoredRun | null> {
  for (const url of shown) {
    URL.revokeObjectURL(url);
  }
  shown = [];
  const run = await get<SavedRun>(key(clipId));
  if (!run?.variants.every((variant) => !cut(variant) || variant.project)) {
    return null;
  }
  const url = (blob: Blob | null) => {
    if (!blob) {
      return null;
    }
    const made = URL.createObjectURL(blob);
    shown.push(made);
    return made;
  };
  return {
    savedAt: run.savedAt,
    rankedBy: run.rankedBy,
    rationale: run.rationale,
    variants: run.variants.map(({ video, poster, project, ...rest }) => {
      if (project) {
        projects.set(rest.id, project);
      }
      return { ...rest, videoUrl: url(video), posterUrl: url(poster), steps: [] };
    }),
  };
}
