"use client";

import { useSyncExternalStore } from "react";
import { useAgentToken } from "@/lib/agent-link";
import type { EditSession } from "@/lib/session";
import { timeAgo } from "../format";
import { IconPlug } from "../icons";
import { island } from "../island";
import { useClock, useHydrated } from "../store";

export type AgentPopoverProps = {
  connected: boolean;
  tone: string;
  state: string;
  url: string;
  onOpen(): void;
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
  const { agent } = session;
  const token = useAgentToken();
  const link = useSyncExternalStore(agent.subscribe, agent.get, agent.get);
  const now = useClock(15000);
  const origin = useHydrated() ? window.location.origin : "";

  const url = `${origin}/mcp/${token}`;
  const connected = link.client !== null;
  const offline = link.relay === "offline";
  const tone = connected ? "bg-success" : offline ? "bg-danger" : "bg-muted";
  const state = connected
    ? `${link.client} connected${link.lastCallAt ? ` · last call ${timeAgo(link.lastCallAt, now)}` : ""}`
    : offline
      ? "Link offline. Retrying…"
      : "Waiting for an agent";

  return (
    <AgentPopover
      connected={connected}
      tone={tone}
      state={state}
      url={url}
      onOpen={agent.connect}
      onReset={agent.reset}
    />
  );
}
