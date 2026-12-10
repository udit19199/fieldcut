import type { LedState } from "@/components/ui/led";
import { Led } from "@/components/ui/led";

type Status = "running" | "ok" | "error";

const STATE: Record<Status, LedState> = { running: "live", ok: "done", error: "failed" };

const LABEL: Record<Status, string> = { running: "Running", ok: "Done", error: "Failed" };

export function StatusIcon({ status }: { status: Status }) {
  return (
    <span role="img" aria-label={LABEL[status]} className="flex size-4 shrink-0 items-center justify-center">
      <Led state={STATE[status]} />
    </span>
  );
}
