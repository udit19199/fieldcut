"use client";

import { useEffect, useRef, useState } from "react";
import { formatDuration } from "../format";
import { IconPause, IconPlay } from "../icons";

const VIDEO = "aspect-video w-full rounded-lg bg-black object-contain";

export function BeforeAfter({ beforeUrl, afterUrl }: { beforeUrl: string; afterUrl: string }) {
  const before = useRef<HTMLVideoElement>(null);
  const after = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);

  function toggle() {
    const [a, b] = [before.current, after.current];
    if (!a || !b) return;
    if (a.paused) {
      b.currentTime = a.currentTime;
      a.play();
      b.play();
    } else {
      a.pause();
      b.pause();
    }
  }

  function scrub(seconds: number) {
    for (const video of [before.current, after.current]) {
      if (video) video.currentTime = Math.min(seconds, video.duration);
    }
    setTime(seconds);
  }

  function measure() {
    setLength(Math.max(before.current?.duration || 0, after.current?.duration || 0));
  }

  useEffect(measure, []);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-2 gap-2">
        <figure className="flex flex-col gap-1.5">
          <video
            ref={before}
            src={beforeUrl}
            className={VIDEO}
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={measure}
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => after.current?.pause()}
          />
          <figcaption className="text-xs text-muted">Original</figcaption>
        </figure>
        <figure className="flex flex-col gap-1.5">
          <video
            ref={after}
            src={afterUrl}
            className={VIDEO}
            muted
            playsInline
            preload="auto"
            onLoadedMetadata={measure}
          />
          <figcaption className="text-xs text-muted">Export</figcaption>
        </figure>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={playing ? "Pause both" : "Play both"}
          className="press hit flex size-9 shrink-0 items-center justify-center rounded-full bg-raised hover:bg-hover"
          onClick={toggle}
        >
          {playing ? <IconPause size={16} /> : <IconPlay size={16} />}
        </button>
        <input
          type="range"
          aria-label="Scrub both videos"
          min={0}
          max={length || 1}
          step={0.01}
          value={time}
          onChange={(event) => scrub(Number(event.target.value))}
          className="h-9 min-w-0 flex-1"
        />
        <span className="shrink-0 font-mono text-xs text-muted tabular-nums">
          {formatDuration(time)} / {formatDuration(length)}
        </span>
      </div>
    </div>
  );
}
