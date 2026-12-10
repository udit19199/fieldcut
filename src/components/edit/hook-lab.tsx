"use client";

import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { useState } from "react";

import { IconChevron, IconX } from "@/components/ui/icons";
import { Picture } from "@/components/ui/picture";
import type { Hook, HookVariant } from "@/lib/contract";
import type { EditSession } from "@/lib/session";

import { toast } from "../shell/toasts";
import { button, field, tag } from "../ui";
import { SessionError } from "./session-error";
import { StatusIcon } from "./status-icon";
import { useFlip } from "./use-flip";

const FIELDS: { key: keyof Hook; title: string }[] = [
  { key: "picture", title: "Picture" },
  { key: "on_screen_text", title: "On screen" },
  { key: "speech", title: "Speech" },
  { key: "sound", title: "Sound" },
];

function playInView(video: HTMLVideoElement) {
  const observer = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  });
  observer.observe(video);
  return () => {
    observer.disconnect();
  };
}

function Preview({ variant }: { variant: HookVariant }) {
  return (
    <div
      className={`media-frame relative aspect-video w-[48%] shrink-0 self-start overflow-hidden rounded-sm ${variant.status === "cutting" ? "shimmer" : "bg-black"}`}
    >
      {variant.posterUrl && <Picture src={variant.posterUrl} alt="" sizes="180px" className="object-cover" />}
      {variant.videoUrl && (
        <video
          ref={playInView}
          src={variant.videoUrl}
          className="fade-in absolute inset-0 size-full object-cover"
          muted
          loop
          playsInline
          preload="metadata"
        />
      )}
      {variant.status === "failed" && (
        <span className="text-danger absolute inset-0 flex items-center justify-center">
          <IconX />
        </span>
      )}
    </div>
  );
}

function Progress({ variant }: { variant: HookVariant }) {
  if (variant.steps.length === 0) {
    return (
      <p className="text-tag text-muted flex items-center gap-2">
        <StatusIcon status="running" />
        Waiting for the editor
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-1">
      {variant.steps.slice(-3).map((step) => (
        <li key={step.id} className="enter text-tag flex min-w-0 items-center gap-2">
          <StatusIcon status={step.status} />
          <span className={`truncate ${step.status === "error" ? "text-danger" : "text-muted"}`}>
            {step.tool}
          </span>
        </li>
      ))}
    </ul>
  );
}

function record(variant: HookVariant): string | null {
  if (!variant.standing) {
    return null;
  }
  const { wins, ties, losses, inconclusive = 0 } = variant.standing;
  const tied = ties === 0 ? "" : `, tied ${ties}`;
  const unclear = inconclusive === 0 ? "" : `, ${inconclusive} without a result`;
  return `Won ${wins} of ${wins + ties + losses + inconclusive} comparisons${tied}${unclear}`;
}

function VariantCard({
  variant,
  canUse,
  applied,
  onUse,
}: {
  variant: HookVariant;
  canUse: boolean;
  applied: boolean;
  onUse(): void;
}) {
  const usable = variant.status === "ready" || variant.status === "ranked";
  const top = variant.rank === 1;
  const { hook } = variant;
  const headline = hook?.on_screen_text || hook?.picture || variant.idea;
  const won = record(variant);
  return (
    <Collapsible
      render={<article />}
      className={`card flex flex-col gap-1 rounded-lg p-1 ${top ? "border-line-strong" : ""}`}
    >
      <div className="flex gap-3">
        <Preview variant={variant} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-1 pr-2">
          <div className="flex h-5 items-center gap-2">
            {variant.rank !== null && (
              <span className={tag(top)}>{String(variant.rank).padStart(2, "0")}</span>
            )}
            <h3 className="text-meta min-w-0 flex-1 truncate font-medium">{variant.label}</h3>
            {variant.status === "cutting" && <span className="text-tag text-muted shrink-0">Cutting</span>}
            {variant.status === "failed" && <span className="text-tag text-danger shrink-0">Failed</span>}
          </div>
          {variant.status === "cutting" ? (
            <Progress variant={variant} />
          ) : (
            <p
              className={`line-clamp-3 break-words ${hook ? "text-meta" : "text-tag text-muted"}`}
              title={headline}
            >
              {hook?.on_screen_text && !/^["“'‘]/.test(headline) ? `“${headline}”` : headline}
            </p>
          )}
          {won && <p className="text-tag text-muted">{won}</p>}
        </div>
      </div>
      {hook && (
        <CollapsiblePanel className="overflow-hidden transition-opacity duration-(--duration-exit) data-ending-style:opacity-0 data-starting-style:opacity-0">
          <dl className="border-line-soft mx-1 grid grid-cols-[80px_1fr] gap-x-3 gap-y-1.5 border-t px-1 pt-2.5 pb-1.5">
            {FIELDS.map(({ key, title }) => (
              <div key={key} className="contents">
                <dt className="text-tag text-muted">{title}</dt>
                <dd className="text-tag text-soft break-words">{hook[key] || "None"}</dd>
              </div>
            ))}
          </dl>
        </CollapsiblePanel>
      )}
      {(usable || hook) && (
        <div className="flex gap-1">
          {usable && (
            <button
              type="button"
              disabled={!canUse || applied}
              data-action="edit.hooks.apply"
              onClick={onUse}
              className={`${button(top && !applied ? "primary" : "secondary", "sm")} flex-1`}
            >
              {applied ? "On the timeline" : "Use this cut"}
            </button>
          )}
          {hook && (
            <CollapsibleTrigger className={`${button("ghost", "sm")} group/details gap-1 px-2.5`}>
              Details
              <span className="transition-transform duration-(--duration) motion-reduce:transition-none group-data-open/details:rotate-180">
                <IconChevron />
              </span>
            </CollapsibleTrigger>
          )}
        </div>
      )}
    </Collapsible>
  );
}

function Lanes() {
  return (
    <ul className="flex flex-col gap-2" aria-hidden="true">
      {["A", "B", "C"].map((name) => (
        <li key={name} className="card flex gap-3 rounded-lg p-1">
          <div className="shimmer aspect-video w-[48%] shrink-0 rounded-sm" />
          <div className="flex min-w-0 flex-1 flex-col gap-2 py-1 pr-2">
            <div className="flex h-5 items-center justify-between gap-2">
              <span className="text-meta font-medium">Opening {name}</span>
              <span className="text-tag text-muted">Writing</span>
            </div>
            <span className="bg-raised h-3 w-4/5 rounded-sm" />
            <span className="bg-raised h-3 w-3/5 rounded-sm" />
          </div>
        </li>
      ))}
    </ul>
  );
}

const WHY_SHOWN = 2;

function Sentences({ items, className = "" }: { items: string[]; className?: string }) {
  return (
    <ul className={`text-meta text-soft flex flex-col gap-1.5 ${className}`}>
      {items.map((sentence) => (
        <li key={sentence}>{sentence}</li>
      ))}
    </ul>
  );
}

function Why({ text }: { text: string }) {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const rest = sentences.slice(WHY_SHOWN);
  return (
    <Collapsible className="flex flex-col gap-1.5">
      <Sentences items={sentences.slice(0, WHY_SHOWN)} />
      {rest.length > 0 && (
        <>
          <CollapsiblePanel className="overflow-hidden transition-opacity duration-(--duration-exit) data-ending-style:opacity-0 data-starting-style:opacity-0">
            <Sentences items={rest} className="pt-0.5" />
          </CollapsiblePanel>
          <CollapsibleTrigger
            className={`${button("ghost", "sm")} group/why -ml-2.5 gap-1 self-start px-2.5`}
          >
            <span className="group-data-open/why:hidden">Show {rest.length} more</span>
            <span className="hidden group-data-open/why:inline">Show less</span>
            <span className="transition-transform duration-(--duration) motion-reduce:transition-none group-data-open/why:rotate-180">
              <IconChevron />
            </span>
          </CollapsibleTrigger>
        </>
      )}
    </Collapsible>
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
        <p className="text-meta font-medium">
          {rankedBy === "attentiongrab"
            ? "Ranked by AttentionGrab, pairwise"
            : "Ranked by an open model. AttentionGrab did not answer."}
        </p>
        {rationale && <Why text={rationale} />}
      </div>
    );
  }
  if (!rationale) {
    return null;
  }
  return (
    <div className="border-danger/40 flex flex-col gap-1 rounded-lg border px-3 py-2.5">
      <p className="text-meta text-danger font-medium">Not ranked</p>
      <p className="text-tag text-muted break-words">{rationale}</p>
    </div>
  );
}

export function HookLab({
  session,
  running,
  onCut,
  onOpenSample,
}: {
  session: EditSession;
  running: boolean;
  onCut(): void;
  onOpenSample(): void;
}) {
  const [applied, setApplied] = useState<HookVariant | null>(null);
  const idle = session.clip !== null && session.status === "ready";
  const saved = running || session.variants.length > 0 ? null : session.savedRun;
  const run = saved ?? session;
  const ordered = [...run.variants].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  const flip = useFlip(ordered.map((variant) => variant.id).join(","));
  const done = session.variants.filter((variant) => variant.status !== "cutting").length;
  const hasRun = run.variants.length > 0;

  return (
    <div className="flex min-h-0 flex-1 [scrollbar-gutter:stable] flex-col gap-5 overflow-y-auto p-3">
      <SessionError text={session.error} />
      {session.clip === null ? (
        <div className="m-auto flex flex-col items-center gap-4 text-center">
          <p className="text-body font-medium">Three openings, ranked</p>
          <button
            type="button"
            className={button("secondary", "sm")}
            data-action="edit.sample"
            onClick={onOpenSample}
          >
            Use the sample advert
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <label htmlFor="brief" className="sr-only">
              Brief
            </label>
            <textarea
              id="brief"
              value={session.brief}
              onChange={(event) => {
                session.setBrief(event.target.value);
              }}
              placeholder="What is the advert for, who is it for, and what is the offer?"
              className={`${field} field-sizing-content max-h-44 min-h-24 resize-none`}
            />
            <button
              type="button"
              disabled={!idle}
              data-command="cut-hooks"
              data-action="edit.hooks.cut"
              onClick={onCut}
              className={`${button(running || hasRun ? "secondary" : "primary")} w-full ${running ? "disabled:opacity-100" : ""}`}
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
            {!running && !hasRun && <p className="text-tag text-muted">About 3 minutes.</p>}
          </div>
          {saved && <p className="text-tag text-muted -mb-3">Saved run from {savedAtText(saved.savedAt)}</p>}
          <RankLine rankedBy={run.rankedBy} rationale={run.rationale} />
          {running && session.variants.length === 0 && <Lanes />}
          <ul className="flex flex-col gap-2">
            {ordered.map((variant) => (
              <li key={variant.id} ref={flip(variant.id)} className="enter">
                <VariantCard
                  variant={variant}
                  canUse={idle}
                  applied={applied === variant}
                  onUse={() => {
                    session.applyVariant(variant.id, variant.label);
                    setApplied(variant);
                    toast({ tone: "ok", text: `${variant.label} is on the timeline` });
                  }}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
