"use client";

import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import { useEffect, useRef, useState } from "react";
import { formatDuration } from "../format";
import { IconPause, IconPlay } from "../icons";

const VIDEO = "media-frame aspect-video w-full rounded-lg bg-black object-contain";

export function BeforeAfter({ beforeUrl, afterUrl }: { beforeUrl: string; afterUrl: string }) {
  const before = useRef<HTMLVideoElement>(null);
  const after = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [lengths, setLengths] = useState({ before: 0, after: 0 });
  const length = lengths.after;

  function toggle() {
    const [a, b] = [after.current, before.current];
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
      if (video?.duration) video.currentTime = Math.min(seconds, video.duration);
    }
    setTime(seconds);
  }

  function measure() {
    setLengths({ before: before.current?.duration || 0, after: after.current?.duration || 0 });
  }

  useEffect(measure, []);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-1 gap-3">
        <figure className="flex flex-col-reverse gap-1.5">
          <video
            ref={before}
            src={beforeUrl}
            className={VIDEO}
            muted
            playsInline
            preload="metadata"
            onLoadedMetadata={measure}
          />
          <figcaption className="text-caps font-medium text-faint uppercase tnum">
            Before{lengths.before ? ` · ${formatDuration(lengths.before)}` : ""}
          </figcaption>
        </figure>
        <figure className="flex flex-col-reverse gap-1.5">
          <video
            ref={after}
            src={afterUrl}
            className={VIDEO}
            muted
            playsInline
            preload="metadata"
            onLoadedMetadata={measure}
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => before.current?.pause()}
          />
          <figcaption className="text-caps font-medium text-faint uppercase tnum">
            After{lengths.after ? ` · ${formatDuration(lengths.after)}` : ""}
          </figcaption>
        </figure>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={playing ? "Pause both" : "Play both"}
          className="press hit flex size-8 shrink-0 items-center justify-center rounded-full bg-text text-bg"
          onClick={toggle}
        >
          {playing ? <IconPause size={16} /> : <IconPlay size={16} />}
        </button>
        <Slider
          value={time}
          onValueChange={scrub}
          min={0}
          max={length || 1}
          step={0.05}
          largeStep={1}
          format={formatDuration}
          className="min-w-0 flex-1"
        >
          <SliderControl className="flex h-8 cursor-pointer items-center">
            <SliderTrack className="relative h-1 w-full rounded-full bg-pressed">
              <SliderIndicator className="absolute inset-y-0 rounded-full bg-accent" />
              <SliderThumb
                aria-label="Scrub both videos"
                className="absolute top-1/2 size-3.5 rounded-full bg-text shadow-[0_1px_3px_rgb(0_0_0/0.5)] transition-[scale] duration-(--duration-press) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent data-dragging:scale-110"
              />
            </SliderTrack>
          </SliderControl>
        </Slider>
        <span className="shrink-0 font-mono text-meta text-muted tnum">
          {formatDuration(time)} / {formatDuration(length)}
        </span>
      </div>
    </div>
  );
}
