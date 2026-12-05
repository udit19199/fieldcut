import type { EditSession } from "@/lib/session";
import { IconChevron, IconDownload } from "../icons";
import { button } from "../ui";
import { BeforeAfter } from "./before-after";

export function ExportStatus({ session }: { session: EditSession }) {
  if (session.status === "exporting") {
    const progress = session.exportProgress ?? 0;
    return (
      <div className="flex flex-col gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center justify-between text-xs text-muted">
          <span>Exporting</span>
          <span className="font-mono tabular-nums">{Math.round(progress * 100)}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-raised">
          <div
            className="h-full origin-left rounded-full bg-accent transition-transform duration-(--duration) ease-linear"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
      </div>
    );
  }
  if (session.exportUrl && session.originalUrl) {
    return (
      <details open className="group shrink-0 border-b border-line">
        <summary className="flex h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-1.5 text-sm font-medium">
            Export ready
            <span className="text-muted transition-transform duration-(--duration) group-open:rotate-180">
              <IconChevron size={16} />
            </span>
          </span>
          <a href={session.exportUrl} download="fieldcut-export.mp4" className={button("primary", "sm")}>
            <IconDownload size={16} />
            Download
          </a>
        </summary>
        <div className="px-4 pb-3">
          <BeforeAfter beforeUrl={session.originalUrl} afterUrl={session.exportUrl} />
        </div>
      </details>
    );
  }
  return null;
}
