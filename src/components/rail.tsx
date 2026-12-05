"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { IconCompass, IconScissors, IconSpark, IconStack } from "./icons";

const ITEMS: { href: string; label: string; icon: ReactNode }[] = [
  { href: "/", label: "Explore", icon: <IconCompass /> },
  { href: "/create", label: "Create", icon: <IconSpark /> },
  { href: "/edit", label: "Edit", icon: <IconScissors /> },
  { href: "/library", label: "Library", icon: <IconStack /> },
];

export function Rail() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(64px+env(safe-area-inset-bottom))] items-start border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:inset-y-0 md:right-auto md:h-auto md:w-20 md:flex-col md:items-center md:border-t-0 md:border-r md:pb-4"
    >
      <Link
        href="/"
        className="hidden h-16 items-center text-[15px] font-semibold tracking-[-0.02em] md:flex"
      >
        Fieldcut
      </Link>
      <ul className="flex w-full flex-1 md:flex-col md:items-center md:gap-1">
        {ITEMS.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <li key={item.href} className="flex-1 md:flex-none">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`press flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium md:h-14 md:w-16 md:rounded-xl ${active ? "text-text md:bg-raised" : "text-faint hover:bg-raised hover:text-text"}`}
              >
                {item.icon}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link href="/about" className="hidden text-[11px] font-medium text-faint hover:text-text md:block">
        About
      </Link>
    </nav>
  );
}
