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
import { usePathname, useRouter } from "next/navigation";

import { IconSearch } from "@/components/ui/icons";

import { kbd } from "../ui";
import type { Command as Entry } from "./commands";
import { focusPrompt, PAGE_COMMANDS, promptField } from "./commands";

const BASE: Entry[] = [
  { id: "go-explore", label: "Explore", group: "Go to", href: "/explore" },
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
  for (const entry of entries) {
    groups.set(entry.group, [...(groups.get(entry.group) ?? []), entry]);
  }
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
  const all = [
    ...(PAGE_COMMANDS[usePathname()] ?? []),
    ...BASE.filter((entry) => entry.id !== "prompt" || promptField() !== null),
  ];

  function run(id: string) {
    const entry = all.find((candidate) => candidate.id === id);
    if (!entry) {
      return;
    }
    onOpenChange(false);
    if (entry.href) {
      router.push(entry.href);
    }
    requestAnimationFrame(() => entry.run?.());
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="fixed inset-0 bg-[rgb(3_3_5/0.6)]" />
      <DialogContent
        keepMounted
        className="text-text fixed inset-x-0 top-[12dvh] mx-auto w-[min(92vw,560px)] outline-none"
      >
        <DialogTitle className="sr-only">Command menu</DialogTitle>
        <Command onAction={run} className="float flex flex-col overflow-hidden rounded-lg">
          <div className="border-line text-muted flex h-12 items-center gap-2.5 border-b px-4">
            <IconSearch />
            <CommandInput
              aria-label="Search pages and actions"
              placeholder="Search pages and actions…"
              className="text-field text-text placeholder:text-placeholder md:text-body h-full min-w-0 flex-1 bg-transparent outline-none"
            />
            <span className={kbd}>esc</span>
          </div>
          <CommandEmpty className="text-muted hidden px-3 py-6 text-center data-empty:block">
            No page or action matches.
          </CommandEmpty>
          <CommandList className="max-h-[min(60dvh,420px)] overflow-y-auto p-1 empty:hidden">
            {grouped(all).map((group) => (
              <CommandGroup key={group.name}>
                <CommandGroupLabel className="text-tag text-muted px-2.5 pt-3 pb-1">
                  {group.name}
                </CommandGroupLabel>
                {group.entries.map((entry) => (
                  <CommandItem
                    key={entry.id}
                    value={entry.id}
                    label={entry.label}
                    className="text-meta text-soft data-highlighted:bg-hover data-highlighted:text-text flex h-10 cursor-default items-center justify-between gap-3 rounded-sm px-2.5"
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
