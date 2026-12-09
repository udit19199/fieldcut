"use client";

import { usePathname } from "next/navigation";

import { IconSignIn, IconSignOut } from "@/components/ui/icons";
import { useStore } from "@/lib/store";

import { isActive, jobs } from "../create/use-generation";
import { IntentLink } from "./intent-link";
import { SignOut } from "./sign-out";

interface Entry {
  key: string;
  href: string;
  label: string;
  current: boolean;
}

const LINK =
  "press flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-1.5 font-mono sm:px-2 text-meta lowercase select-none";

function entries(path: string, signedIn: boolean): Entry[] {
  return [
    { key: "explore", href: "/explore", label: "explore", current: path === "/explore" },
    { key: "create", href: "/create", label: "create", current: path === "/create" },
    { key: "edit", href: "/edit", label: "edit", current: path === "/edit" },
    { key: "library", href: "/library", label: "library", current: path === "/library" },
    ...(signedIn
      ? [
          { key: "projects", href: "/projects", label: "projects", current: path.startsWith("/projects") },
          { key: "settings", href: "/settings", label: "settings", current: path.startsWith("/settings") },
        ]
      : []),
  ];
}

function Pending() {
  const count = useStore(jobs).filter(isActive).length;
  if (count === 0) {
    return null;
  }
  return <span className="text-tag text-accent tnum font-mono">{count}</span>;
}

const IDLE = "text-muted hover:bg-hover hover:text-text";

export function TopNav({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  if (pathname === "/") {
    return null;
  }
  const onAuthPage = pathname === "/signin" || pathname === "/signup";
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
        {pathname === "/consent" ? null : (
          <div className="no-scrollbar ml-auto flex min-w-0 items-center gap-0.5 overflow-x-auto sm:gap-1">
            {entries(pathname, signedIn).map((entry) => (
              <IntentLink
                key={entry.key}
                href={entry.href}
                aria-current={entry.current ? "page" : undefined}
                className={`${LINK} ${entry.current ? "text-text" : IDLE}`}
              >
                {entry.current && <span aria-hidden="true" className="bg-accent size-1 rounded-full" />}
                {entry.label}
                {entry.key === "create" && <Pending />}
              </IntentLink>
            ))}
            {signedIn ? (
              <SignOut
                className={`${LINK} ${IDLE} cursor-pointer data-disabled:opacity-60 data-pending:opacity-60`}
              >
                <span className="sm:hidden">
                  <IconSignOut />
                </span>
                <span className="max-sm:sr-only">sign out</span>
              </SignOut>
            ) : null}
            {!(signedIn || onAuthPage) && (
              <IntentLink href="/signin" className={`${LINK} ${IDLE}`}>
                <span className="sm:hidden">
                  <IconSignIn />
                </span>
                <span className="max-sm:sr-only">sign in</span>
              </IntentLink>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}
