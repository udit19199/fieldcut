import type { Boot } from "./editor-boot";

export function IncomingClip({ url, boot }: { url: string; boot: Boot }) {
  const percent = boot.phase === "download" && boot.ratio >= 0 ? ` · ${Math.round(boot.ratio * 100)}%` : "";
  return (
    <div className="relative flex aspect-video flex-col bg-black lg:absolute lg:inset-0 lg:z-10 lg:aspect-auto">
      <video src={url} controls muted playsInline preload="auto" className="min-h-0 w-full flex-1" />
      <p role="status" className="shrink-0 px-3 py-2 text-tag text-muted tnum">
        {boot.phase === "ready" ? "Opening in the editor…" : `Loading the editor${percent}`}
      </p>
    </div>
  );
}
