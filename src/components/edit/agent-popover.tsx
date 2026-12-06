"use client";

import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import { useEffect, useState } from "react";
import { IconCheck, IconPlug, IconRefresh } from "../icons";
import { button, label } from "../ui";
import { type AgentPopoverProps, TRIGGER } from "./connect-agent";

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

export default function AgentPopover({ connected, tone, state, url, onReset }: AgentPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label="Connect an agent"
        className={`${TRIGGER} ${connected ? "text-text" : "text-muted"}`}
      >
        <IconPlug size={16} />
        Agent
        {connected && <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />}
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="pop float flex w-[320px] flex-col gap-3 rounded-xl p-3"
        data-connect-agent
      >
        <div className="flex flex-col gap-1">
          <PopoverTitle className="text-label font-medium">Connect an agent</PopoverTitle>
          <p className="flex items-center gap-2 text-meta text-muted">
            <span className={`size-1.5 shrink-0 rounded-full ${tone}`} />
            <span className="truncate" data-link-state>
              {state}
            </span>
          </p>
        </div>
        <CopyLine name="Claude Code" text={`claude mcp add --transport http fieldcut ${url}`} />
        <CopyLine name="Any MCP client" text={url} />
        <PopoverDescription className="text-meta text-faint">
          Anyone with this link can edit and export this video and generate with the fal key saved here. It
          stops working when you close this tab.
        </PopoverDescription>
        <button
          type="button"
          onClick={onReset}
          title="The current link stops working"
          className={`${button("ghost", "xs")} -ml-1 self-start`}
        >
          <IconRefresh size={14} />
          New link
        </button>
      </PopoverContent>
    </Popover>
  );
}
