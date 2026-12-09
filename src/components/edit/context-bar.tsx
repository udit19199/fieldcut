import { Hint } from "@/components/ui/hint";
import { IconDownload, IconSidebar, IconUndo } from "@/components/ui/icons";
import { island } from "@/components/ui/island";
import { formatDuration } from "@/lib/format";
import type { EditSession } from "@/lib/session";

import { button } from "../ui";

export const PANEL_BUTTON = "w-8 px-0 max-lg:hidden data-pressed:border-line-strong data-pressed:bg-hover";

const PanelToggle = island<{ open: boolean; onToggle(): void }>(
  async () => await import("./panel-toggle"),
  ({ open, onToggle }) => (
    <button
      type="button"
      aria-label="Assistant panel"
      aria-pressed={open}
      data-command="panel"
      onClick={onToggle}
      className={`${button("secondary", "sm")} ${PANEL_BUTTON}`}
    >
      <IconSidebar />
    </button>
  ),
);

const STATUS: Record<EditSession["status"], string> = {
  loading: "Starting the editor",
  ready: "Ready",
  busy: "Editing",
  exporting: "Exporting",
};

const DOT: Record<EditSession["status"], string> = {
  loading: "bg-faint",
  ready: "bg-accent",
  busy: "bg-text",
  exporting: "bg-text",
};

export function ContextBar({
  session,
  cutting,
  opening,
  panelOpen,
  onTogglePanel,
  onExport,
}: {
  session: EditSession;
  cutting: boolean;
  opening: string | null;
  panelOpen: boolean;
  onTogglePanel(): void;
  onExport(): void;
}) {
  const { clip, status } = session;
  const exporting = status === "exporting";
  const working = status === "busy" || exporting;
  const percent = Math.round(Math.min(1, Math.max(0, session.exportProgress ?? 0)) * 100);
  const state = cutting && status === "busy" ? "Cutting hooks" : STATUS[status];

  return (
    <div
      className={`border-line bg-surface relative h-10 shrink-0 items-center gap-3 border-b pr-2 pl-4 ${clip ? "flex" : "hidden lg:flex"}`}
    >
      {clip ? (
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="text-meta truncate" title={clip.name}>
            {clip.name}
          </span>
          <span className="text-tag text-muted tnum shrink-0 font-mono">
            {formatDuration(session.timeline?.durationS ?? clip.durationS)}
          </span>
        </p>
      ) : (
        <p className="text-meta text-muted truncate">{opening ? `Opening ${opening}…` : "No clip open"}</p>
      )}
      <p className="text-meta text-muted flex shrink-0 items-center gap-1.5" role="status">
        <span className={`size-1.5 rounded-full ${DOT[status]}`} />
        <span className={status === "ready" ? "sr-only" : "max-sm:sr-only"}>{state}</span>
      </p>
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {clip && (
          <>
            <Hint label="Undo the last edit">
              <button
                type="button"
                aria-label="Undo the last edit"
                disabled={working || status === "loading"}
                data-command="undo"
                data-action="edit.undo"
                onClick={session.undo}
                className={`${button("secondary", "sm")} w-8 px-0`}
              >
                <IconUndo />
              </button>
            </Hint>
            <button
              type="button"
              disabled={status !== "ready" && !exporting}
              data-command="export"
              data-action="edit.export"
              onClick={onExport}
              className={`${button("primary", "sm")} min-w-[88px]`}
            >
              {exporting ? <span className="spinner size-3.5" /> : <IconDownload />}
              {exporting ? <span className="tnum">{percent}%</span> : "Export"}
            </button>
          </>
        )}
        <PanelToggle open={panelOpen} onToggle={onTogglePanel} />
      </div>
      {working && (
        <span className="indeterminate pointer-events-none absolute inset-x-0 -bottom-px h-px overflow-hidden" />
      )}
    </div>
  );
}
