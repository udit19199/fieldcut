"use client";

import { usePathname } from "next/navigation";

import { useStore } from "@/lib/store";

import { isActive, jobs } from "../create/use-generation";
import { IntentLink } from "./intent-link";

interface Entry {
  key: string;
  href: string;
  label: string;
  current: boolean;
}

const LINK =
  "press flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-2 font-mono text-meta lowercase select-none";

function entries(path: string): Entry[] {
  return [
    { key: "explore", href: "/explore", label: "explore", current: path === "/explore" },
    { key: "create", href: "/create", label: "create", current: path === "/create" },
    { key: "edit", href: "/edit", label: "edit", current: path === "/edit" },
    { key: "library", href: "/library", label: "library", current: path === "/library" },
  ];
}

function Pending() {
  const count = useStore(jobs).filter(isActive).length;
  if (count === 0) {
    return null;
  }
  return <span className="text-tag text-accent tnum font-mono">{count}</span>;
}

export function TopNav() {
  const pathname = usePathname();
  if (pathname === "/") {
    return null;
  }
  return (
    <nav
      aria-label="Main"
      className="border-line bg-bg/90 sticky top-0 z-40 h-(--nav) border-b backdrop-blur-sm"
    >
      <div className="mx-auto flex h-full max-w-[1280px] items-center gap-4 px-4 md:gap-6 md:px-6">
        <IntentLink
          href="/"
          aria-label="Fieldcut home"
          className="press text-body text-text flex h-9 shrink-0 items-center rounded-sm font-semibold tracking-tight"
        >
          Fieldcut
        </IntentLink>
        <div className="no-scrollbar ml-auto flex min-w-0 items-center gap-1 overflow-x-auto">
          {entries(pathname).map((entry) => (
            <IntentLink
              key={entry.key}
              href={entry.href}
              aria-current={entry.current ? "page" : undefined}
              className={`${LINK} ${entry.current ? "text-text" : "text-muted hover:bg-hover hover:text-text"}`}
            >
              {entry.current && <span aria-hidden="true" className="bg-accent size-1 rounded-full" />}
              {entry.label}
              {entry.key === "create" && <Pending />}
            </IntentLink>
          ))}
        </div>
      </div>
    </nav>
  );
}
