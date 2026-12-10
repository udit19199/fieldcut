"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Suspense } from "react";

import { isActive, jobs } from "@/components/create/use-generation";
import {
  IconCompass,
  IconHooks,
  IconInfo,
  IconScissors,
  IconSearch,
  IconSpark,
  IconStack,
} from "@/components/ui/icons";
import { island } from "@/components/ui/island";
import { Led } from "@/components/ui/led";
import { useStore } from "@/lib/store";

import { openCommandMenu } from "./command-menu";
import { IntentLink } from "./intent-link";

export interface RailEntry {
  key: string;
  href?: string;
  label: string;
  icon: ReactNode;
  current: boolean;
  className: string;
}

type Glyph = typeof IconCompass;

const ITEM =
  "press relative flex flex-1 flex-col items-center justify-center gap-1 text-tag outline-offset-[-2px] md:h-14 md:w-14 md:flex-none md:rounded-md md:border md:border-transparent";
const IDLE = "text-muted hover:text-text md:hover:bg-raised";
const CURRENT = "text-text md:border-line md:bg-raised";

export const BAR = "flex flex-1 md:flex-col md:items-center md:gap-1 md:pt-1";

function entries(path: string, tab: string | null): RailEntry[] {
  const item = (key: string, href: string, label: string, Glyph: Glyph, current: boolean, extra = "") => ({
    key,
    href,
    label,
    icon: <Glyph weight={current ? "fill" : "regular"} />,
    current,
    className: `${ITEM} ${current ? CURRENT : IDLE} ${extra}`,
  });
  return [
    item("explore", "/", "Explore", IconCompass, path === "/"),
    item("create", "/create", "Create", IconSpark, path === "/create"),
    item("edit", "/edit", "Edit", IconScissors, path === "/edit" && tab !== "hooks"),
    item(
      "hooks",
      "/edit?sample=car-fragrance&tab=hooks",
      "Hook Lab",
      IconHooks,
      path === "/edit" && tab === "hooks",
      "max-md:hidden",
    ),
    item("library", "/library", "Library", IconStack, path === "/library"),
    {
      key: "search",
      label: "Search",
      icon: <IconSearch />,
      current: false,
      className: `${ITEM} ${IDLE} md:mt-auto`,
    },
    item("about", "/about", "About", IconInfo, path === "/about", "max-md:hidden"),
  ];
}

function Pending() {
  const count = useStore(jobs).filter(isActive).length;
  if (count === 0) {
    return null;
  }
  return (
    <span className="absolute top-1.5 right-1.5 md:top-1 md:right-1">
      <Led state="live">
        <span className="text-text tnum">{count}</span>
      </Led>
    </span>
  );
}

export function EntryContent({ entry }: { entry: RailEntry }) {
  return (
    <>
      {entry.current && (
        <span className="bg-accent absolute top-0 h-0.5 w-6 rounded-full md:top-1/2 md:left-[-5px] md:h-5 md:w-0.5 md:-translate-y-1/2" />
      )}
      {entry.icon}
      {entry.label}
      {entry.key === "create" && <Pending />}
    </>
  );
}

const RailBar = island<{ entries: RailEntry[] }>(
  async () => await import("./rail-bar"),
  ({ entries: list }) => (
    <div className={BAR}>
      {list.map((entry) =>
        entry.href ? (
          <IntentLink
            key={entry.key}
            href={entry.href}
            aria-current={entry.current ? "page" : undefined}
            className={entry.className}
          >
            <EntryContent entry={entry} />
          </IntentLink>
        ) : (
          <button key={entry.key} type="button" onClick={openCommandMenu} className={entry.className}>
            <EntryContent entry={entry} />
          </button>
        ),
      )}
    </div>
  ),
);

function RailView({ tab }: { tab: string | null }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="border-line bg-bg/92 md:bg-surface fixed inset-x-0 bottom-0 z-40 flex h-[calc(60px+env(safe-area-inset-bottom))] border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:inset-y-0 md:right-auto md:h-auto md:w-(--rail) md:flex-col md:items-center md:border-t-0 md:border-r md:pb-3 md:backdrop-blur-none"
    >
      <Link
        href="/"
        className="text-tag hidden h-14 items-center font-medium md:flex"
        aria-label="Fieldcut home"
      >
        Fieldcut
      </Link>
      <RailBar entries={entries(pathname, tab)} />
    </nav>
  );
}

function RailWithTab() {
  return <RailView tab={useSearchParams().get("tab")} />;
}

export function Rail() {
  return (
    <Suspense fallback={<RailView tab={null} />}>
      <RailWithTab />
    </Suspense>
  );
}
