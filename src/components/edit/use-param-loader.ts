import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import type { Clip } from "@/lib/contract";
import { getClip } from "@/lib/library";
import type { EditSession } from "@/lib/session";
import { galleryEdit, SAMPLE_NAME, sampleClip } from "./sample";

export type Opening = { source: () => Promise<Clip | undefined> };

function takeInstruction(): string | null {
  const url = new URL(window.location.href);
  const instruction = url.searchParams.get("instruction");
  if (!instruction) return null;
  url.searchParams.delete("instruction");
  window.history.replaceState(window.history.state, "", url);
  return instruction;
}

export function useParamLoader(session: EditSession, cut: () => void) {
  const params = useSearchParams();
  const clipId = params.get("clip");
  const sample = params.get("sample");
  const gallery = params.get("gallery");
  const lab = params.get("lab") === "1";
  const tab = params.get("tab");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [opening, setOpening] = useState<Opening | null>(() => {
    if (clipId) return { source: () => getClip(clipId) };
    if (sample) return { source: () => sampleClip(sample) };
    if (!gallery) return null;
    return {
      source: async () => {
        const { clip, instruction } = await galleryEdit(gallery);
        setDraft(instruction);
        return clip;
      },
    };
  });
  const [name, setName] = useState(
    sample ? "the sample advert" : gallery ? "the gallery source clip" : "your clip",
  );
  const latest = useRef(session);
  latest.current = session;
  const started = useRef<Opening | null>(null);
  const cutting = useRef(false);

  async function load(next: Opening) {
    started.current = next;
    setOpening(next);
    try {
      const clip = await next.source();
      if (!clip) {
        setError("That clip is not in this browser's library.");
        return;
      }
      if (!(await latest.current.loadClip(clip))) return;
      const instruction = takeInstruction();
      if (instruction) await latest.current.send(instruction);
      if (lab && !cutting.current) {
        cutting.current = true;
        cut();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setOpening(null);
    }
  }

  function open(source: Opening["source"], title: string) {
    setError(null);
    setName(title);
    load({ source });
  }

  return {
    tab: lab ? "hooks" : tab,
    error,
    draft,
    opening,
    name,
    start() {
      if (opening && started.current !== opening) load(opening);
    },
    open(clip: Clip) {
      open(async () => clip, clip.name);
    },
    openSample() {
      open(() => sampleClip(SAMPLE_NAME), "the sample advert");
    },
  };
}
