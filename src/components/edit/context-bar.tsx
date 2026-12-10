import { Hint } from "@/components/ui/hint";
import { IconDownload, IconSidebar, IconUndo } from "@/components/ui/icons";
import { island } from "@/components/ui/island";
import type { LedState } from "@/components/ui/led";
import { Led } from "@/components/ui/led";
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

const LED: Record<EditSession["status"], LedState> = {
  loading: "waiting",
  ready: "done",
  busy: "live",
  exporting: "live",
};

export function ContextBar({
  session,
  cutting,
  opening,
  panelOpen,
  exportOpen,
  onTogglePanel,
  onExport,
}: {
  session: EditSession;
  cutting: boolean;
  opening: string | null;
  panelOpen: boolean;
  exportOpen: boolean;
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
          <span className="legend tnum shrink-0">
            {formatDuration(session.timeline?.durationS ?? clip.durationS)}
          </span>
        </p>
      ) : (
        <p className="text-meta text-muted truncate">{opening ? `Opening ${opening}…` : "No clip open"}</p>
      )}
      <p className="flex shrink-0" role="status">
        <Led state={LED[status]}>
          <span className={status === "ready" ? "sr-only" : "max-sm:sr-only"}>{state}</span>
        </Led>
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
              className={`${button(exportOpen ? "secondary" : "primary", "sm")} min-w-[88px]`}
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
