"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { isActive, jobs } from "./create/use-generation";
import { IconCompass, IconHooks, IconInfo, IconScissors, IconSearch, IconSpark, IconStack } from "./icons";
import { openCommandMenu } from "./shell/command-menu";
import { useStore } from "./store";

type Item = {
  href: string;
  label: string;
  icon: ReactNode;
  phone: boolean;
  match(path: string, tab: string | null): boolean;
};

const ITEMS: Item[] = [
  { href: "/", label: "Explore", icon: <IconCompass />, phone: true, match: (path) => path === "/" },
  { href: "/create", label: "Create", icon: <IconSpark />, phone: true, match: (path) => path === "/create" },
  {
    href: "/edit",
    label: "Edit",
    icon: <IconScissors />,
    phone: true,
    match: (path, tab) => path === "/edit" && tab !== "hooks",
  },
  {
    href: "/edit?sample=car-fragrance&tab=hooks",
    label: "Hook Lab",
    icon: <IconHooks />,
    phone: false,
    match: (path, tab) => path === "/edit" && tab === "hooks",
  },
  {
    href: "/library",
    label: "Library",
    icon: <IconStack />,
    phone: true,
    match: (path) => path === "/library",
  },
];

const ITEM =
  "press relative flex flex-col items-center justify-center gap-1 text-[11px] leading-none font-medium md:h-14 md:w-14 md:rounded-xl";

function Pending() {
  const count = useStore(jobs).filter(isActive).length;
  if (count === 0) return null;
  return (
    <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center gap-0.5 rounded-full bg-accent px-1 font-mono text-[10px] text-accent-ink tnum md:top-1 md:right-1">
      {count}
    </span>
  );
}

function RailView({ tab }: { tab: string | null }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(60px+env(safe-area-inset-bottom))] border-t border-line bg-bg/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:inset-y-0 md:right-auto md:h-auto md:w-(--rail) md:flex-col md:items-center md:border-t-0 md:border-r md:bg-surface md:pb-3 md:backdrop-blur-none"
    >
      <Link
        href="/"
        className="hidden h-14 items-center text-[13px] font-semibold tracking-[-0.03em] md:flex"
        aria-label="Fieldcut home"
      >
        Fieldcut
      </Link>
      <ul className="flex flex-1 md:flex-none md:flex-col md:items-center md:gap-1 md:pt-1">
        {ITEMS.map((item) => {
          const active = item.match(pathname, tab);
          return (
            <li key={item.label} className={`flex-1 md:flex-none ${item.phone ? "" : "hidden md:block"}`}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`${ITEM} h-full ${active ? "text-text md:bg-hover" : "text-faint hover:text-text md:hover:bg-raised"}`}
              >
                {active && (
                  <span className="absolute top-0 h-0.5 w-6 rounded-full bg-accent md:top-1/2 md:left-[-4px] md:h-5 md:w-0.5 md:-translate-y-1/2" />
                )}
                {item.icon}
                {item.label}
                {item.href === "/create" && <Pending />}
              </Link>
            </li>
          );
        })}
        <li className="flex-1 md:hidden">
          <button type="button" onClick={openCommandMenu} className={`${ITEM} h-full w-full text-faint`}>
            <IconSearch />
            Search
          </button>
        </li>
      </ul>
      <div className="mt-auto hidden flex-col items-center gap-1 md:flex">
        <button
          type="button"
          onClick={openCommandMenu}
          aria-keyshortcuts="Meta+K Control+K"
          className={`${ITEM} text-faint hover:bg-raised hover:text-text`}
        >
          <IconSearch />
          Search
        </button>
        <Link
          href="/about"
          aria-current={pathname === "/about" ? "page" : undefined}
          className={`${ITEM} ${pathname === "/about" ? "bg-hover text-text" : "text-faint hover:bg-raised hover:text-text"}`}
        >
          <IconInfo />
          About
        </Link>
      </div>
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
