type Status = "running" | "ok" | "error";

const COLOR: Record<Status, string> = { running: "text-muted", ok: "text-text", error: "text-danger" };

const LABEL: Record<Status, string> = { running: "Running", ok: "Done", error: "Failed" };

const DRAW = "stroke-dashoffset var(--duration-panel) var(--ease-out) 80ms";

export function StatusIcon({ status, size = 16 }: { status: Status; size?: number }) {
  const running = status === "running";
  return (
    <svg
      role="img"
      aria-label={LABEL[status]}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 transition-colors duration-(--duration) ${COLOR[status]}`}
    >
      <g
        style={{
          transformOrigin: "8px 8px",
          opacity: running ? 1 : 0,
          transform: running ? "scale(1)" : "scale(0.5)",
          transition:
            "opacity var(--duration-exit) var(--ease-out), transform var(--duration-exit) var(--ease-out)",
        }}
      >
        <circle
          cx="8"
          cy="8"
          r="5.5"
          pathLength={1}
          strokeDasharray="0.7 1"
          className="origin-center [transform-box:fill-box] animate-[spin_700ms_linear_infinite] motion-reduce:animate-none"
        />
      </g>
      <path
        d="M3.8 8.4 6.6 11.2 12.2 4.8"
        pathLength={1}
        strokeDasharray="1 1"
        style={{ strokeDashoffset: status === "ok" ? 0 : 1, transition: DRAW }}
      />
      <path
        d="M4.8 4.8 11.2 11.2M11.2 4.8 4.8 11.2"
        pathLength={1}
        strokeDasharray="1 1"
        style={{ strokeDashoffset: status === "error" ? 0 : 1, transition: DRAW }}
      />
    </svg>
  );
}
