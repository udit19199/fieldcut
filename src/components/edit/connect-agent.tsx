"use client";

import { useEffect, useState } from "react";
import { useAgentLink } from "@/lib/agent-link";
import type { EditSession } from "@/lib/session";
import { Popover } from "../create/chip-group";
import { timeAgo } from "../format";
import { IconCheck, IconRefresh, IconSpark } from "../icons";
import { button, label } from "../ui";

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
      <div className="flex items-start gap-1.5 rounded-lg bg-raised p-1.5 pl-2.5 shadow-[inset_0_0_0_1px_var(--color-line-2)]">
        <code className="min-w-0 flex-1 py-1 font-mono text-[11px] leading-4 break-all text-muted">
          {text}
        </code>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
          className={`${button("secondary", "xs")} w-16`}
          aria-label={`Copy ${name}`}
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

  useEffect(() => setOrigin(window.location.origin), []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const url = `${origin}/mcp/${link.token}`;
  const connected = link.client !== null;
  const state = !link.online
    ? "Not reachable yet"
    : connected
      ? `${link.client} connected${link.lastCallAt ? ` · last call ${timeAgo(link.lastCallAt, now)}` : ""}`
      : "Waiting for an agent";

  return (
    <div className="ml-auto lg:ml-0">
      <Popover
        side="bottom"
        align="end"
        label="Connect an agent"
        triggerClass="press relative flex size-8 items-center justify-center rounded-lg text-faint hover:bg-hover hover:text-text"
        trigger={
          <>
            <IconSpark size={16} />
            <span
              className={`absolute top-1.5 right-1.5 size-1.5 rounded-full ${connected ? "bg-success" : "bg-transparent"}`}
            />
          </>
        }
      >
        {() => (
          <div className="flex w-80 flex-col gap-3 p-2.5" data-connect-agent>
            <div className="flex flex-col gap-1">
              <p className="text-label font-medium">Connect an agent</p>
              <p className="flex items-center gap-2 text-meta text-muted">
                <span
                  className={`size-1.5 shrink-0 rounded-full ${connected ? "bg-success" : link.online ? "bg-accent" : "bg-faint"}`}
                />
                <span className="truncate" data-link-state>
                  {state}
                </span>
              </p>
            </div>
            <CopyLine name="Claude Code" text={`claude mcp add --transport http fieldcut ${url}`} />
            <CopyLine name="Other MCP clients" text={url} />
            <p className="text-meta text-faint">
              Anyone with this link can edit, render and export the video in this tab, and spend the fal
              credit of a key saved here. It works only while this tab stays open.
            </p>
            <button type="button" onClick={link.reset} className={`${button("ghost", "xs")} self-start`}>
              <IconRefresh size={14} />
              Reset link
            </button>
          </div>
        )}
      </Popover>
    </div>
  );
}
