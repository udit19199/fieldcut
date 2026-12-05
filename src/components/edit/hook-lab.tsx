"use client";

import { useEffect, useRef, useState } from "react";
import type { Hook, HookVariant } from "@/lib/contract";
import type { EditSession } from "@/lib/session";
import { IconCheck, IconHooks, IconX } from "../icons";
import { Picture } from "../picture";
import { toast } from "../shell/toasts";
import { button, field, label } from "../ui";
import { useSavedRun } from "./saved-run";
import { StatusIcon } from "./status-icon";
import { useFlip } from "./use-flip";

const FIELDS: { key: keyof Hook; title: string }[] = [
  { key: "picture", title: "Picture" },
  { key: "on_screen_text", title: "On screen" },
  { key: "speech", title: "Speech" },
  { key: "sound", title: "Sound" },
];

function Preview({ variant }: { variant: HookVariant }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) element.play().catch(() => undefined);
      else element.pause();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      className={`media-frame relative aspect-video overflow-hidden rounded-lg bg-black ${variant.status === "cutting" ? "shimmer" : ""}`}
    >
      {variant.posterUrl && (
        <Picture src={variant.posterUrl} alt="" sizes="380px" className="object-contain" />
      )}
      {variant.videoUrl && (
        <video
          ref={video}
          src={variant.videoUrl}
          className="fade-in absolute inset-0 size-full object-contain"
          muted
          loop
          playsInline
          preload="auto"
        />
      )}
      {variant.status === "failed" && (
        <span className="absolute inset-0 flex items-center justify-center gap-1.5 text-meta text-danger">
          <IconX size={14} />
          This opening could not be cut
        </span>
      )}
    </div>
  );
}

function Progress({ variant }: { variant: HookVariant }) {
  const recent = variant.steps.slice(-3);
  if (variant.steps.length === 0) {
    return (
      <p className="flex items-center gap-2 text-meta text-muted">
        <StatusIcon status="running" size={12} />
        Waiting for its turn in the editor
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <p className="text-meta text-faint tnum">{variant.steps.length} tool calls</p>
      <ul className="flex flex-col gap-1">
        {recent.map((step) => (
          <li key={step.id} className="enter flex items-center gap-2 font-mono text-meta">
            <StatusIcon status={step.status} size={12} />
            <span className={step.status === "error" ? "text-danger" : "text-muted"}>{step.tool}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const PLACES = ["First", "Second", "Third"];

function standing(variant: HookVariant, total: number): string | null {
  if (variant.rank === null || total < 2) return null;
  if (variant.rank === total) return `Last of ${total}`;
  return `${PLACES[variant.rank - 1] ?? `#${variant.rank}`} of ${total}`;
}

function VariantCard({
  variant,
  place,
  canUse,
  applied,
  onUse,
  blockedBy,
}: {
  variant: HookVariant;
  place: string | null;
  canUse: boolean;
  applied: boolean;
  onUse(): void;
  blockedBy: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const usable = variant.status === "ready" || variant.status === "ranked";
  const top = variant.rank === 1;
  const long = FIELDS.some(({ key }) => (variant.hook?.[key].length ?? 0) > 90);
  return (
    <article
      className={`flex flex-col gap-3 rounded-xl bg-surface p-2.5 transition-shadow duration-(--duration) ${top ? "shadow-[0_0_0_1px_var(--color-accent)]" : "shadow-[0_0_0_1px_var(--color-line-2)]"}`}
    >
      <Preview variant={variant} />
      <div className="flex items-center gap-2 px-0.5">
        {variant.rank !== null && (
          <span
            className={`flex h-5 items-center rounded-md px-1.5 font-mono text-meta font-medium tnum ${top ? "bg-accent text-accent-ink" : "bg-pressed text-text"}`}
          >
            #{variant.rank}
          </span>
        )}
        <h3 className="min-w-0 flex-1 truncate text-label font-medium">{variant.label}</h3>
        {place && (
          <span className={`text-meta font-medium ${top ? "text-text" : "text-muted"}`}>{place}</span>
        )}
        {variant.status === "cutting" && <span className="text-meta text-muted">Cutting</span>}
        {variant.status === "ready" && <span className="text-meta text-muted">Cut</span>}
      </div>
      {!variant.hook && (
        <p className="line-clamp-3 px-0.5 text-meta text-muted" title={variant.idea}>
          {variant.idea}
        </p>
      )}
      {variant.status === "cutting" && (
        <div className="px-0.5">
          <Progress variant={variant} />
        </div>
      )}
      {variant.hook && (
        <dl className="grid grid-cols-[80px_1fr] gap-x-3 gap-y-1.5 border-t border-line px-0.5 pt-2.5">
          {FIELDS.map(({ key, title }) => (
            <div key={key} className="contents">
              <dt className="pt-px text-caps font-medium text-faint uppercase">{title}</dt>
              <dd className={`text-meta break-words ${expanded ? "" : "line-clamp-3"}`}>
                {variant.hook?.[key] || "None"}
              </dd>
            </div>
          ))}
          {long && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className="press col-start-2 w-fit text-meta font-medium text-muted hover:text-text"
            >
              {expanded ? "Show less" : "Show all text"}
            </button>
          )}
        </dl>
      )}
      {usable && (
        <button
          type="button"
          disabled={!canUse || applied}
          aria-describedby={blockedBy ?? undefined}
          onClick={onUse}
          className={`${button(top && !applied ? "primary" : "secondary", "sm")} w-full`}
        >
          {applied && <IconCheck size={14} />}
          {applied ? "On the timeline" : "Use this cut"}
        </button>
      )}
    </article>
  );
}

function Lanes() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      {["A", "B", "C"].map((name) => (
        <div
          key={name}
          className="flex flex-col gap-3 rounded-xl p-2.5 shadow-[0_0_0_1px_var(--color-line-2)]"
        >
          <div className="shimmer aspect-video rounded-lg" />
          <div className="flex items-center gap-2 px-0.5">
            <span className="text-label font-medium">Opening {name}</span>
            <span className="ml-auto text-meta text-faint">Writing</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function Why({ text }: { text: string }) {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  return (
    <div className="flex flex-col gap-1">
      <p className={label}>Why</p>
      {sentences.length > 1 ? (
        <ul className="flex flex-col gap-1.5 text-meta text-muted">
          {sentences.map((sentence) => (
            <li key={sentence}>{sentence}</li>
          ))}
        </ul>
      ) : (
        <p className="text-meta text-muted">{text}</p>
      )}
    </div>
  );
}

function savedAtText(at: number): string {
  const when = new Date(at);
  const time = when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return when.toDateString() === new Date().toDateString()
    ? `today at ${time}`
    : `${when.toLocaleDateString([], { day: "numeric", month: "short" })} at ${time}`;
}

function RankLine({ rankedBy, rationale }: { rankedBy: EditSession["rankedBy"]; rationale: string | null }) {
  if (rankedBy) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-label font-medium">
          {rankedBy === "attentiongrab" ? "Ranked by AttentionGrab" : "Ranked by open model"}
        </p>
        {rationale && <Why text={rationale} />}
      </div>
    );
  }
  if (!rationale) return null;
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-danger/10 px-3 py-2.5">
      <p className="text-label font-medium text-danger">Not ranked</p>
      <p className="text-meta break-words text-muted">{rationale}</p>
    </div>
  );
}

export function HookLab({
  session,
  hidden,
  running,
  onCut,
  onOpenSample,
}: {
  session: EditSession;
  hidden: boolean;
  running: boolean;
  onCut(): void;
  onOpenSample(): void;
}) {
  const [applied, setApplied] = useState<string | null>(null);
  const idle = session.clip !== null && session.status === "ready";
  const restored = useSavedRun(session);
  const saved = running ? null : restored;
  const run = saved ?? session;
  const ordered = [...run.variants].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  const total = run.variants.filter((variant) => variant.rank !== null).length;
  const flip = useFlip(ordered.map((variant) => variant.id).join());
  const done = session.variants.filter((variant) => variant.status !== "cutting").length;
  const hasRun = run.variants.length > 0;

  useEffect(() => {
    if (session.variants.length === 0) setApplied(null);
  }, [session.variants.length]);

  return (
    <div role="tabpanel" hidden={hidden} className={`${hidden ? "hidden" : "flex"} min-h-0 flex-1 flex-col`}>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 [scrollbar-gutter:stable]">
        {session.clip === null ? (
          <div className="m-auto flex max-w-[32ch] flex-col items-center gap-3 text-center">
            <span className="text-faint">
              <IconHooks size={24} />
            </span>
            <p className="text-body font-medium">Three openings, ranked</p>
            <p className="text-muted">
              Hook Lab re-cuts the first 3 seconds of an advert three ways, exports a preview of each and
              ranks them.
            </p>
            <button type="button" className={button("primary", "sm")} onClick={onOpenSample}>
              Use the sample advert
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <label htmlFor="brief" className={label}>
                Brief
              </label>
              <textarea
                id="brief"
                rows={4}
                value={session.brief}
                onChange={(event) => session.setBrief(event.target.value)}
                placeholder="What is the advert for, who is it for, and what is the offer?"
                className={`${field} resize-y leading-[20px]`}
              />
              <button
                type="button"
                disabled={!idle}
                onClick={onCut}
                className={`${button(running ? "secondary" : "primary")} w-full ${running ? "disabled:opacity-100" : ""}`}
              >
                {running && <span className="spinner size-3.5" />}
                {running
                  ? session.variants.length === 0
                    ? "Writing three openings…"
                    : `Cutting · ${done} of ${session.variants.length} done`
                  : hasRun
                    ? "Cut 3 new hooks"
                    : "Cut 3 hooks"}
              </button>
              {!running && !hasRun && (
                <p className="text-meta text-faint">
                  Takes about 2 minutes. The editor is busy while it runs.
                </p>
              )}
            </div>
            {saved && (
              <div className="flex flex-col gap-1 rounded-lg bg-raised px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--color-line-2)]">
                <p className="text-label font-medium">Saved run from {savedAtText(saved.savedAt)}</p>
                <p id="saved-run-note" className="text-meta text-muted">
                  Cut again to apply: saved runs keep the previews, not the timeline.
                </p>
              </div>
            )}
            <RankLine rankedBy={run.rankedBy} rationale={run.rationale} />
            {running && session.variants.length === 0 && <Lanes />}
            <ul className="flex flex-col gap-3">
              {ordered.map((variant) => (
                <li key={variant.id} ref={flip(variant.id)} className="enter">
                  <VariantCard
                    variant={variant}
                    place={standing(variant, total)}
                    canUse={idle && saved === null}
                    blockedBy={saved ? "saved-run-note" : null}
                    applied={applied === variant.id}
                    onUse={() => {
                      session.applyVariant(variant.id);
                      setApplied(variant.id);
                      toast({ tone: "ok", text: `${variant.label} is on the timeline` });
                    }}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
