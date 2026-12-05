"use client";

import type { Hook, HookVariant } from "@/lib/contract";
import type { EditSession } from "@/lib/session";
import { Picture } from "../picture";
import { button, field, label } from "../ui";

const FIELDS: { key: keyof Hook; title: string }[] = [
  { key: "picture", title: "Picture" },
  { key: "on_screen_text", title: "On screen" },
  { key: "speech", title: "Speech" },
  { key: "sound", title: "Sound" },
];

const STATUS_TEXT: Record<HookVariant["status"], string> = {
  cutting: "Cutting",
  ready: "Ready",
  ranked: "Ranked",
  failed: "Failed",
};

function Media({ variant }: { variant: HookVariant }) {
  const frame = "media-frame aspect-video w-full overflow-hidden rounded-lg bg-black";
  if (variant.videoUrl) {
    return (
      <video
        src={variant.videoUrl}
        poster={variant.posterUrl ?? undefined}
        className={`${frame} object-contain`}
        autoPlay
        muted
        loop
        playsInline
      />
    );
  }
  if (variant.posterUrl) {
    return <Picture src={variant.posterUrl} alt="" className={`${frame} object-contain`} />;
  }
  return (
    <div className={`${frame} flex items-center justify-center`}>
      {variant.status === "cutting" && <span className="spinner size-4 text-muted" />}
    </div>
  );
}

function VariantCard({ variant, canUse, onUse }: { variant: HookVariant; canUse: boolean; onUse(): void }) {
  const usable = variant.status === "ready" || variant.status === "ranked";
  const top = variant.rank === 1;
  return (
    <article className="card flex flex-col gap-3 rounded-[20px] p-3">
      <Media variant={variant} />
      <div className="flex items-baseline gap-2.5 px-0.5">
        {variant.rank !== null && (
          <span className="font-mono text-sm font-medium text-text tabular-nums">#{variant.rank}</span>
        )}
        <h3 className="min-w-0 flex-1 truncate text-sm font-medium">{variant.label}</h3>
        <span className="text-xs text-muted">{STATUS_TEXT[variant.status]}</span>
      </div>
      <p className="px-0.5 text-[13px] text-muted">{variant.idea}</p>
      {variant.hook ? (
        <dl className="grid grid-cols-[72px_1fr] gap-x-3 gap-y-1.5 px-0.5">
          {FIELDS.map(({ key, title }) => (
            <div key={key} className="contents">
              <dt className="pt-0.5 text-[11px] tracking-[0.06em] text-faint uppercase">{title}</dt>
              <dd className="text-[13px] break-words">{variant.hook?.[key] || "None"}</dd>
            </div>
          ))}
        </dl>
      ) : (
        variant.status === "cutting" && (
          <div className="flex flex-col gap-2 px-0.5">
            <div className="skeleton h-3 w-full rounded" />
            <div className="skeleton h-3 w-4/5 rounded" />
            <div className="skeleton h-3 w-3/5 rounded" />
          </div>
        )
      )}
      <button
        type="button"
        disabled={!usable || !canUse}
        onClick={onUse}
        className={`${button(top ? "primary" : "secondary", "sm")} w-full`}
      >
        Use this cut
      </button>
    </article>
  );
}

export function HookLab({ session, hidden }: { session: EditSession; hidden: boolean }) {
  const cutting = session.variants.some((variant) => variant.status === "cutting");
  const idle = session.clip !== null && session.status === "ready";
  const ordered = [...session.variants].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));

  return (
    <div hidden={hidden} className={`${hidden ? "hidden" : "flex"} min-h-0 flex-1 flex-col`}>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <div className="flex flex-col gap-2.5">
          <label htmlFor="brief" className={label}>
            Brief
          </label>
          <textarea
            id="brief"
            rows={4}
            value={session.brief}
            onChange={(event) => session.setBrief(event.target.value)}
            placeholder="What is the advert for, and who is it for?"
            className={`${field} resize-y`}
          />
          <button
            type="button"
            disabled={!idle || cutting}
            onClick={session.cutHooks}
            className={`${button("primary")} w-full`}
          >
            {cutting && <span className="spinner size-4" />}
            {cutting ? "Cutting…" : "Cut 3 hooks"}
          </button>
        </div>
        {session.rankedBy && (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium">
              {session.rankedBy === "attentiongrab" ? "Ranked by AttentionGrab" : "Ranked by open model"}
            </p>
            {session.rationale && <p className="max-w-[65ch] text-[13px] text-muted">{session.rationale}</p>}
          </div>
        )}
        {ordered.map((variant) => (
          <VariantCard
            key={variant.id}
            variant={variant}
            canUse={idle}
            onUse={() => session.applyVariant(variant.id)}
          />
        ))}
      </div>
    </div>
  );
}
