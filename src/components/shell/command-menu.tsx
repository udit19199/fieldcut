"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { IconSearch } from "../icons";
import { useStore } from "../store";
import { kbd } from "../ui";
import { type Command, commandSources, focusPrompt } from "./commands";

const BASE: Command[] = [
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

function typing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

export const openCommandMenu = () => window.dispatchEvent(new Event("fieldcut:commands"));

export function CommandMenu() {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const sources = useStore(commandSources);

  const results = useMemo(() => {
    const all = [...Object.values(sources).flat(), ...BASE];
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((command) => words.every((word) => command.label.toLowerCase().includes(word)));
  }, [sources, query]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      } else if (event.key === "/" && !typing(event.target) && !event.metaKey && !event.ctrlKey) {
        if (focusPrompt()) event.preventDefault();
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("fieldcut:commands", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("fieldcut:commands", onOpen);
    };
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery("");
      setActive(0);
      dialog.showModal();
      input.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function choose(command: Command | undefined) {
    if (!command) return;
    setOpen(false);
    if (command.href) router.push(command.href);
    requestAnimationFrame(() => command.run?.());
  }

  let lastGroup = "";

  return (
    <dialog
      ref={ref}
      aria-label="Command menu"
      className="instant mt-[12dvh] mb-auto"
      onClose={() => setOpen(false)}
      onClick={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <div className="float flex w-[min(92vw,560px)] flex-col overflow-hidden rounded-2xl">
        <div className="flex h-12 items-center gap-2.5 border-b border-line px-4 text-muted">
          <IconSearch size={16} />
          <input
            ref={input}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-list"
            aria-activedescendant={results[active] ? `command-${results[active].id}` : undefined}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((index) => Math.min(results.length - 1, index + 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((index) => Math.max(0, index - 1));
              } else if (event.key === "Enter") {
                event.preventDefault();
                choose(results[active]);
              }
            }}
            placeholder="Search pages and actions…"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-faint md:text-body"
          />
          <span className={kbd}>esc</span>
        </div>
        <div id="command-list" role="listbox" className="max-h-[min(60dvh,420px)] overflow-y-auto p-1.5">
          {results.length === 0 && (
            <p className="px-3 py-6 text-center text-muted">No page or action matches “{query}”.</p>
          )}
          {results.map((command, index) => {
            const header = command.group !== lastGroup;
            lastGroup = command.group;
            return (
              <div key={command.id} role="presentation">
                {header && (
                  <p className="px-2.5 pt-2.5 pb-1.5 text-caps font-medium text-faint uppercase">
                    {command.group}
                  </p>
                )}
                <div
                  id={`command-${command.id}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === active}
                  onPointerMove={() => setActive(index)}
                  onClick={() => choose(command)}
                  onKeyDown={() => undefined}
                  className={`flex h-10 cursor-default items-center justify-between gap-3 rounded-lg px-2.5 ${index === active ? "bg-pressed text-text" : "text-muted"}`}
                >
                  <span className="truncate">{command.label}</span>
                  {command.keys && <span className={kbd}>{command.keys}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
