import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import type { Clip } from "@/lib/contract";
import { getClip } from "@/lib/library";
import type { EditSession } from "@/lib/session";

import { galleryEdit, SAMPLE_NAME, sampleClip } from "./sample";

export interface Opening {
  source: () => Promise<Clip | undefined>;
}

export function useParamLoader(session: EditSession, cut: () => void) {
  const params = useSearchParams();
  const clipId = params.get("clip");
  const sample = params.get("sample");
  const gallery = params.get("gallery");
  const lab = params.get("lab") === "1";
  const tab = params.get("tab");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState(params.get("instruction"));
  const [opening, setOpening] = useState<Opening | null>(() => {
    if (clipId) {
      return { source: async () => await getClip(clipId) };
    }
    if (sample) {
      return { source: async () => await sampleClip(sample) };
    }
    if (!gallery) {
      return null;
    }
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
  const [incoming, setIncoming] = useState<string | null>(null);
  const latest = useRef(session);
  latest.current = session;
  const started = useRef<Opening | null>(null);
  const cutting = useRef(false);

  const shown = useRef<string | null>(null);

  function show(url: string | null) {
    if (shown.current) {
      URL.revokeObjectURL(shown.current);
    }
    shown.current = url;
    setIncoming(url);
  }

  async function load(next: Opening) {
    started.current = next;
    setOpening(next);
    try {
      const clip = await next.source();
      if (started.current !== next) {
        return;
      }
      if (!clip) {
        setError("That clip is not in this browser's library.");
        return;
      }
      show(clip.blob.type.startsWith("video/") ? URL.createObjectURL(clip.blob) : null);
      if (!(await latest.current.loadClip(clip))) {
        return;
      }
      if (lab && !cutting.current) {
        cutting.current = true;
        cut();
      }
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : String(error_));
    } finally {
      if (started.current === next) {
        setOpening(null);
        show(null);
      }
    }
  }

  function open(source: Opening["source"], title: string) {
    setError(null);
    setName(title);
    load({ source });
  }

  const resume = useEffectEvent(() => {
    if (opening && started.current !== opening) {
      load(opening);
    }
  });
  const leave = useEffectEvent(() => {
    if (shown.current) {
      URL.revokeObjectURL(shown.current);
    }
  });
  useEffect(() => {
    resume();
    return () => {
      leave();
    };
  }, []);

  return {
    tab: lab ? "hooks" : tab,
    error,
    draft,
    opening,
    incoming,
    name,
    open(clip: Clip) {
      open(async () => clip, clip.name);
    },
    openSample() {
      open(async () => await sampleClip(SAMPLE_NAME), "the sample advert");
    },
  };
}
