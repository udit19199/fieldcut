"use client";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ui-sdk/react/command";
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { IconSearch } from "../icons";
import { useStore } from "../store";
import { kbd } from "../ui";
import { commandSources, type Command as Entry, focusPrompt } from "./commands";

const BASE: Entry[] = [
  { id: "go-explore", label: "Explore", group: "Go to", href: "/" },
  { id: "go-create", label: "Create", group: "Go to", href: "/create" },
  { id: "go-edit", label: "Edit", group: "Go to", href: "/edit" },
  { id: "go-hooks", label: "Hook Lab", group: "Go to", href: "/edit?sample=car-fragrance&tab=hooks" },
  { id: "go-library", label: "Library", group: "Go to", href: "/library" },
  { id: "go-about", label: "About and credits", group: "Go to", href: "/about" },
  {
    id: "sample",
    label: "Open the sample advert in the editor",
    group: "Try",
    href: "/edit?sample=car-fragrance",
  },
  {
    id: "sample-lab",
    label: "Cut 3 hooks for the sample advert",
    group: "Try",
    href: "/edit?sample=car-fragrance&lab=1",
  },
  { id: "prompt", label: "Write a prompt", group: "Try", keys: "/", run: () => focusPrompt() },
];

function grouped(entries: Entry[]): { name: string; entries: Entry[] }[] {
  const groups = new Map<string, Entry[]>();
  for (const entry of entries) groups.set(entry.group, [...(groups.get(entry.group) ?? []), entry]);
  return [...groups].map(([name, list]) => ({ name, entries: list }));
}

export default function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const router = useRouter();
  const sources = useStore(commandSources);
  const all = useMemo(() => [...Object.values(sources).flat(), ...BASE], [sources]);
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  function run(id: string) {
    const entry = all.find((candidate) => candidate.id === id);
    if (!entry) return;
    onOpenChange(false);
    if (entry.href) router.push(entry.href);
    requestAnimationFrame(() => entry.run?.());
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="fixed inset-0 bg-[rgb(3_3_5/0.6)] transition-opacity duration-(--duration-pop) data-ending-style:opacity-0 data-starting-style:opacity-0" />
      <DialogContent
        keepMounted
        className="pop fixed inset-x-0 top-[12dvh] mx-auto w-[min(92vw,560px)] text-text outline-none [--transform-origin:top]"
      >
        <DialogTitle className="sr-only">Command menu</DialogTitle>
        <Command
          query={query}
          onQueryChange={setQuery}
          onAction={run}
          className="float flex flex-col overflow-hidden rounded-2xl"
        >
          <div className="flex h-12 items-center gap-2.5 border-b border-line px-4 text-muted">
            <IconSearch size={16} />
            <CommandInput
              aria-label="Search pages and actions"
              placeholder="Search pages and actions…"
              className="h-full min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-faint md:text-body"
            />
            <span className={kbd}>esc</span>
          </div>
          <CommandEmpty className="hidden px-3 py-6 text-center text-muted data-empty:block">
            No page or action matches.
          </CommandEmpty>
          <CommandList className="max-h-[min(60dvh,420px)] overflow-y-auto p-1.5 empty:hidden">
            {grouped(all).map((group) => (
              <CommandGroup key={group.name}>
                <CommandGroupLabel className="px-2.5 pt-2.5 pb-1.5 text-caps font-medium text-faint uppercase">
                  {group.name}
                </CommandGroupLabel>
                {group.entries.map((entry) => (
                  <CommandItem
                    key={entry.id}
                    value={entry.id}
                    label={entry.label}
                    className="flex h-10 cursor-default items-center justify-between gap-3 rounded-lg px-2.5 text-muted data-highlighted:bg-pressed data-highlighted:text-text"
                  >
                    <span className="truncate">{entry.label}</span>
                    {entry.keys && <span className={kbd}>{entry.keys}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
