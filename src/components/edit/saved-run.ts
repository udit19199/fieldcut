import { get, set } from "idb-keyval";
import { useEffect, useRef, useState } from "react";
import type { HookVariant } from "@/lib/contract";
import type { EditSession } from "@/lib/session";

type SavedVariant = Pick<HookVariant, "id" | "label" | "idea" | "hook" | "status" | "rank" | "standing"> & {
  video: Blob | null;
  poster: Blob | null;
  project: Uint8Array | null;
};

export type SavedRun = {
  savedAt: number;
  rankedBy: EditSession["rankedBy"];
  rationale: string | null;
  variants: SavedVariant[];
};

export type RestoredRun = {
  savedAt: number;
  rankedBy: EditSession["rankedBy"];
  rationale: string | null;
  variants: HookVariant[];
};

const key = (clipId: string) => `hooklab:${clipId}`;

async function blobOf(url: string | null): Promise<Blob | null> {
  if (!url) return null;
  return (await fetch(url)).blob();
}

async function snapshotRun(
  session: Pick<EditSession, "variants" | "rankedBy" | "rationale" | "link">,
): Promise<SavedRun> {
  const variants = await Promise.all(
    session.variants.map(async ({ id, label, idea, hook, status, rank, standing, videoUrl, posterUrl }) => ({
      id,
      label,
      idea,
      hook,
      status,
      rank,
      standing,
      video: await blobOf(videoUrl),
      poster: await blobOf(posterUrl),
      project: session.link.variant(id) ?? null,
    })),
  );
  return { savedAt: Date.now(), rankedBy: session.rankedBy, rationale: session.rationale, variants };
}

function restore(run: SavedRun, session: EditSession, urls: string[]): RestoredRun {
  const url = (blob: Blob | null) => {
    if (!blob) return null;
    const made = URL.createObjectURL(blob);
    urls.push(made);
    return made;
  };
  return {
    savedAt: run.savedAt,
    rankedBy: run.rankedBy,
    rationale: run.rationale,
    variants: run.variants.map(({ video, poster, project, ...rest }) => {
      if (project) session.link.keepVariant(rest.id, project);
      return { ...rest, videoUrl: url(video), posterUrl: url(poster), steps: [] };
    }),
  };
}

function cut(variant: { status: HookVariant["status"] }): boolean {
  return variant.status === "ready" || variant.status === "ranked";
}

function applicable(run: SavedRun): boolean {
  return run.variants.every((variant) => !cut(variant) || variant.project);
}

function finished(variants: HookVariant[]): boolean {
  return (
    variants.length > 0 && variants.every((variant) => variant.status !== "cutting") && variants.some(cut)
  );
}

export function useSavedRun(session: EditSession): RestoredRun | null {
  const [restored, setRestored] = useState<RestoredRun | null>(null);
  const saved = useRef<HookVariant[] | null>(null);
  const clipId = session.clip?.id ?? null;
  const { variants, rankedBy, rationale, status } = session;
  const latest = useRef(session);
  latest.current = session;

  useEffect(() => {
    if (!clipId || status !== "ready" || !finished(variants) || saved.current === variants) return;
    saved.current = variants;
    snapshotRun({ variants, rankedBy, rationale, link: latest.current.link }).then((run) =>
      set(key(clipId), run),
    );
  }, [clipId, status, variants, rankedBy, rationale]);

  useEffect(() => {
    if (!clipId || variants.length > 0) {
      setRestored(null);
      return;
    }
    let live = true;
    const urls: string[] = [];
    get<SavedRun>(key(clipId)).then((run) => {
      if (live) setRestored(run && applicable(run) ? restore(run, latest.current, urls) : null);
    });
    return () => {
      live = false;
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [clipId, variants.length]);

  return restored;
}
