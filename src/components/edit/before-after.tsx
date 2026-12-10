"use client";

import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import { useCallback, useRef, useState } from "react";

import { IconPause, IconPlay } from "@/components/ui/icons";
import { formatDuration } from "@/lib/format";

const VIDEO = "media-frame aspect-video w-full rounded-md bg-black object-contain";

export function BeforeAfter({ beforeUrl, afterUrl }: { beforeUrl: string; afterUrl: string }) {
  const before = useRef<HTMLVideoElement>(null);
  const after = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [lengths, setLengths] = useState({ before: 0, after: 0 });
  const length = lengths.after;

  function toggle() {
    const [a, b] = [after.current, before.current];
    if (!a || !b) {
      return;
    }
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
      if (video?.duration) {
        video.currentTime = Math.min(seconds, video.duration);
      }
    }
    setTime(seconds);
  }

  const measure = useCallback(() => {
    setLengths({ before: before.current?.duration || 0, after: after.current?.duration || 0 });
  }, []);

  return (
    <div ref={measure} className="flex flex-col gap-2.5">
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
          <figcaption className="text-tag text-muted">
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
            onTimeUpdate={(event) => {
              setTime(event.currentTarget.currentTime);
            }}
            onPlay={() => {
              setPlaying(true);
            }}
            onPause={() => {
              setPlaying(false);
            }}
            onEnded={() => before.current?.pause()}
          />
          <figcaption className="text-tag text-muted">
            After{lengths.after ? ` · ${formatDuration(lengths.after)}` : ""}
          </figcaption>
        </figure>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={playing ? "Pause both" : "Play both"}
          className="key hit border-line bg-raised text-text hover:border-line-strong hover:bg-hover flex size-8 shrink-0 items-center justify-center rounded-md border"
          onClick={toggle}
        >
          {playing ? <IconPause /> : <IconPlay />}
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
            <SliderTrack className="bg-pressed relative h-1 w-full rounded-sm">
              <SliderIndicator className="bg-text absolute inset-y-0 rounded-sm" />
              <SliderThumb
                aria-label="Scrub both videos"
                className="bg-text has-focus-visible:outline-accent absolute top-1/2 h-3.5 w-2 rounded-sm transition-[scale] duration-(--duration-press) motion-reduce:transition-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 data-dragging:scale-110"
              />
            </SliderTrack>
          </SliderControl>
        </Slider>
        <span className="text-tag text-muted shrink-0">
          {formatDuration(time)} / {formatDuration(length)}
        </span>
      </div>
    </div>
  );
}
