"use client";

import { useEffect, useState } from "react";
import { useAgentLink } from "@/lib/agent-link";
import type { EditSession } from "@/lib/session";
import { Popover } from "../create/chip-group";
import { timeAgo } from "../format";
import { IconCheck, IconPlug, IconRefresh } from "../icons";
import { button, label } from "../ui";

const FIRST_POLL_MS = 22000;

function CopyLine({ name, text }: { name: string; text: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="flex flex-col gap-1.5">
      <span className={label}>{name}</span>
      <div className="flex h-9 items-center gap-1 rounded-lg bg-raised pr-1 pl-2.5 shadow-[inset_0_0_0_1px_var(--color-line-2)]">
        <code className="min-w-0 flex-1 truncate font-mono text-[11px] leading-4 text-muted" title={text}>
          {text}
        </code>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
          className={`${button("secondary", "xs")} w-[60px]`}
          aria-label={`Copy the ${name} line`}
        >
          {copied ? <IconCheck size={14} /> : "Copy"}
        </button>
      </div>
    </div>
  );
}

export function ConnectAgent({ session }: { session: EditSession }) {
  const link = useAgentLink(session);
  const [now, setNow] = useState(() => Date.now());
  const [origin, setOrigin] = useState("");
  const [settled, setSettled] = useState(false);

  useEffect(() => setOrigin(window.location.origin), []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    const first = setTimeout(() => setSettled(true), FIRST_POLL_MS);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
    };
  }, []);

  const url = `${origin}/mcp/${link.token}`;
  const connected = link.client !== null;
  const tone = connected ? "bg-success" : link.online ? "bg-accent" : "bg-faint";
  const state = connected
    ? `${link.client} connected${link.lastCallAt ? ` · last call ${timeAgo(link.lastCallAt, now)}` : ""}`
    : link.online
      ? "Waiting for an agent to connect"
      : settled
        ? "Link offline. Retrying…"
        : "Opening the link…";

  return (
    <div className="ml-auto">
      <Popover
        side="bottom"
        align="end"
        label="Connect an agent"
        triggerClass={`press flex h-8 items-center gap-1.5 rounded-lg px-2 text-label font-medium hover:bg-hover hover:text-text ${connected ? "text-text" : "text-muted"}`}
        trigger={
          <>
            <IconPlug size={16} />
            Agent
            {connected && <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />}
          </>
        }
      >
        {() => (
          <div className="flex w-[320px] flex-col gap-3 p-2.5" data-connect-agent>
            <div className="flex flex-col gap-1">
              <p className="text-label font-medium">Connect an agent</p>
              <p className="flex items-center gap-2 text-meta text-muted">
                <span className={`size-1.5 shrink-0 rounded-full ${tone}`} />
                <span className="truncate" data-link-state>
                  {state}
                </span>
              </p>
            </div>
            <CopyLine name="Claude Code" text={`claude mcp add --transport http fieldcut ${url}`} />
            <CopyLine name="Any MCP client" text={url} />
            <p className="text-meta text-faint">
              Anyone with this link can edit and export this video and generate with the fal key saved here.
              It stops working when you close this tab.
            </p>
            <button
              type="button"
              onClick={link.reset}
              title="The current link stops working"
              className={`${button("ghost", "xs")} -ml-1 self-start`}
            >
              <IconRefresh size={14} />
              New link
            </button>
          </div>
        )}
      </Popover>
    </div>
  );
}
