"use client";

import type { PointerEvent, ReactNode } from "react";
import { useCallback, useRef, useState } from "react";

import { Picture } from "@/components/ui/picture";

export function ScrubMedia({
  poster,
  source,
  fit = "cover",
  sizes,
  eager = false,
  children,
}: {
  poster: string | undefined;
  source: string | Blob;
  fit?: "cover" | "contain";
  sizes?: string;
  eager?: boolean;
  children?: ReactNode;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const made = useRef<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [live, setLive] = useState(false);

  function mouse(event: PointerEvent) {
    return event.pointerType === "mouse";
  }

  const start = useCallback(() => {
    made.current ??= typeof source === "string" ? source : URL.createObjectURL(source);
    setSrc(made.current);
    setLive(true);
    video.current?.play().catch(() => {});
  }, [source]);

  const leave = useCallback(() => {
    clearTimeout(rest.current);
    setLive(false);
    video.current?.pause();
  }, []);

  function enter(event: PointerEvent) {
    if (mouse(event)) {
      start();
    }
  }

  const follow = useCallback(
    (element: HTMLDivElement) => {
      const card = element.closest("article") ?? element;
      const blur = (event: FocusEvent) => {
        if (!(event.relatedTarget instanceof Node && card.contains(event.relatedTarget))) {
          leave();
        }
      };
      card.addEventListener("focusin", start);
      card.addEventListener("focusout", blur);
      return () => {
        clearTimeout(rest.current);
        card.removeEventListener("focusin", start);
        card.removeEventListener("focusout", blur);
        if (made.current?.startsWith("blob:")) {
          URL.revokeObjectURL(made.current);
        }
        made.current = null;
        setSrc(null);
      };
    },
    [start, leave],
  );

  function move(event: PointerEvent<HTMLDivElement>) {
    const element = video.current;
    if (!mouse(event) || !element?.duration) {
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    element.pause();
    element.currentTime = ratio * element.duration;
    clearTimeout(rest.current);
    rest.current = setTimeout(async () => await element.play().catch(() => {}), 450);
  }

  function tick() {
    const element = video.current;
    if (element && line.current && element.duration) {
      line.current.style.transform = `scaleX(${element.currentTime / element.duration})`;
    }
  }

  const fitClass = fit === "cover" ? "object-cover" : "object-contain";

  return (
    <div
      ref={follow}
      className="absolute inset-0"
      onPointerEnter={enter}
      onPointerMove={move}
      onPointerLeave={leave}
    >
      {poster && <Picture src={poster} alt="" sizes={sizes} eager={eager} className={fitClass} />}
      {src && (
        <video
          ref={video}
          src={src}
          muted
          loop
          playsInline
          autoPlay
          preload="none"
          onTimeUpdate={tick}
          onSeeked={tick}
          className={`absolute inset-0 size-full transition-opacity duration-(--duration-exit) ${fitClass} ${live ? "opacity-100" : "opacity-0"}`}
        />
      )}
      {children}
      <span
        ref={line}
        aria-hidden="true"
        className={`bg-text absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 transition-opacity duration-(--duration-exit) ${live ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}
