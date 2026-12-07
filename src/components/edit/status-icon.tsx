import { IconCheck, IconSpinner, IconX } from "@/components/ui/icons";

type Status = "running" | "ok" | "error";

const COLOR: Record<Status, string> = {
  running: "text-muted motion-safe:animate-spin",
  ok: "text-text",
  error: "text-danger",
};

const LABEL: Record<Status, string> = { running: "Running", ok: "Done", error: "Failed" };

export function StatusIcon({ status }: { status: Status }) {
  return (
    <span role="img" aria-label={LABEL[status]} className={`flex shrink-0 ${COLOR[status]}`}>
      {status === "running" ? <IconSpinner /> : status === "ok" ? <IconCheck /> : <IconX />}
    </span>
  );
}
