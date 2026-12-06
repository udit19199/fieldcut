"use client";

import { useEffect, useState } from "react";
import { useAgentLink } from "@/lib/agent-link";
import type { EditSession } from "@/lib/session";
import { timeAgo } from "../format";
import { IconPlug } from "../icons";
import { island } from "../island";

export type AgentPopoverProps = {
  connected: boolean;
  tone: string;
  state: string;
  url: string;
  onReset(): void;
};

export const TRIGGER =
  "press ml-auto flex h-7 items-center gap-1.5 rounded-md border border-transparent px-2 text-meta hover:border-line hover:text-text data-open:border-line data-open:bg-raised";

const AgentPopover = island<AgentPopoverProps>(
  () => import("./agent-popover"),
  ({ connected }) => (
    <button
      type="button"
      aria-label="Connect an agent"
      className={`${TRIGGER} ${connected ? "text-text" : "text-muted"}`}
    >
      <IconPlug />
      Agent
    </button>
  ),
);

export function ConnectAgent({ session }: { session: EditSession }) {
  const link = useAgentLink(session);
  const [now, setNow] = useState(() => Date.now());
  const [origin, setOrigin] = useState("");

  useEffect(() => setOrigin(window.location.origin), []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const url = `${origin}/mcp/${link.token}`;
  const connected = link.client !== null;
  const offline = link.relay === "offline";
  const tone = connected ? "bg-success" : offline ? "bg-danger" : "bg-accent";
  const state = connected
    ? `${link.client} connected${link.lastCallAt ? ` · last call ${timeAgo(link.lastCallAt, now)}` : ""}`
    : offline
      ? "Link offline. Retrying…"
      : "Waiting for an agent";

  return <AgentPopover connected={connected} tone={tone} state={state} url={url} onReset={link.reset} />;
}
