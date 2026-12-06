import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Clip } from "@/lib/contract";
import { getClip } from "@/lib/library";
import type { EditSession } from "@/lib/session";
import { galleryEdit, SAMPLE_NAME, sampleClip } from "./sample";

export type Opening = { source: () => Promise<Clip | undefined> };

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

  useEffect(() => {
    if (session.status !== "ready" || !opening || started.current === opening) return;
    started.current = opening;
    opening
      .source()
      .then((clip) => {
        if (clip) latest.current.loadClip(clip);
        else setError("That clip is not in this browser's library.");
      })
      .catch((failure: unknown) => setError(failure instanceof Error ? failure.message : String(failure)))
      .finally(() => setOpening(null));
  }, [session.status, opening]);

  useEffect(() => {
    if (!lab || cutting.current) return;
    if (session.clip && session.timeline && session.status === "ready") {
      cutting.current = true;
      cut();
    }
  }, [lab, session.clip, session.timeline, session.status, cut]);

  return {
    tab: lab ? "hooks" : tab,
    error,
    draft,
    opening,
    name,
    open(clip: Clip) {
      setError(null);
      setName(clip.name);
      setOpening({ source: async () => clip });
    },
    openSample() {
      setError(null);
      setName("the sample advert");
      setOpening({ source: () => sampleClip(SAMPLE_NAME) });
    },
  };
}
