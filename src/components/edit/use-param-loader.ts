import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getClip } from "@/lib/library";
import type { EditSession } from "@/lib/session";
import { sampleClip } from "./sample";

export function useParamLoader(session: EditSession): { lab: boolean; error: string | null } {
  const params = useSearchParams();
  const clipId = params.get("clip");
  const sample = params.get("sample");
  const lab = params.get("lab") === "1";
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(session);
  latest.current = session;
  const loading = useRef(false);
  const cutting = useRef(false);

  useEffect(() => {
    if (session.status !== "ready" || loading.current) return;
    const source = clipId ? getClip(clipId) : sample ? sampleClip(sample) : null;
    if (!source) return;
    loading.current = true;
    source
      .then((clip) => {
        if (clip) latest.current.loadClip(clip);
        else setError("That clip is not in this browser's library.");
      })
      .catch((failure: unknown) => setError(failure instanceof Error ? failure.message : String(failure)));
  }, [session.status, clipId, sample]);

  useEffect(() => {
    if (!lab || cutting.current) return;
    if (session.clip && session.timeline && session.status === "ready") {
      cutting.current = true;
      latest.current.cutHooks();
    }
  }, [lab, session.clip, session.timeline, session.status]);

  return { lab, error };
}
