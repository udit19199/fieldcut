"use client";

import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import { CopyLine } from "@/components/ui/copy-line";

import { button } from "../ui";

import type { AgentPopoverProps } from "./connect-agent";
import { TRIGGER } from "./connect-agent";

export default function AgentPopover({ connected, tone, state, url, onOpen, onReset }: AgentPopoverProps) {
  return (
    <Popover onOpenChange={(open) => open && onOpen()}>
      <PopoverTrigger
        aria-label="Connect an agent"
        data-agent-trigger
        className={`${TRIGGER} ${connected ? "text-text" : "text-muted"}`}
      >
        Agent
        {connected && <span aria-hidden="true" className="bg-success size-1.5" />}
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="pop float flex w-[340px] flex-col gap-3 rounded-lg p-3"
        data-connect-agent
      >
        <div className="flex flex-col gap-1">
          <PopoverTitle className="text-meta font-medium">Connect an agent</PopoverTitle>
          <p className="text-tag text-muted flex items-center gap-2">
            <span className={`size-1.5 shrink-0 rounded-full ${tone}`} />
            <span className="truncate" data-link-state>
              {state}
            </span>
          </p>
        </div>
        <CopyLine name="Claude Code" text={`claude mcp add --transport http fieldcut ${url}`} />
        <CopyLine name="Any MCP client" text={url} />
        <PopoverDescription className="text-tag text-muted">
          Anyone with this link can edit and export this video. It stops when you close this tab.
        </PopoverDescription>
        <button
          type="button"
          onClick={onReset}
          title="The current link stops working"
          className={`${button("ghost", "xs")} -ml-1 self-start`}
        >
          New link
        </button>
      </PopoverContent>
    </Popover>
  );
}
