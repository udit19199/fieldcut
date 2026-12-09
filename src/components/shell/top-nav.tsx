"use client";

import { usePathname } from "next/navigation";

import { IconArrowUpRight, Logo } from "@/components/ui/icons";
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
  "press flex min-h-11 shrink-0 items-center gap-0.5 whitespace-nowrap px-0.5 text-[14px] select-none hover:text-white";

function entries(path: string, signedIn: boolean): Entry[] {
  return [
    { key: "explore", href: "/explore", label: "Explore", current: path === "/explore" },
    { key: "create", href: "/create", label: "Create", current: path === "/create" },
    { key: "edit", href: "/edit", label: "Edit", current: path === "/edit" },
    { key: "library", href: "/library", label: "Library", current: path === "/library" },
    ...(signedIn
      ? [
          { key: "projects", href: "/projects", label: "Projects", current: path.startsWith("/projects") },
          { key: "settings", href: "/settings", label: "Settings", current: path.startsWith("/settings") },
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

export function TopNav({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  if (pathname === "/") {
    return null;
  }
  return (
    <nav aria-label="Main" className="bg-bg sticky top-0 z-40 h-(--nav)">
      <div className="mx-auto flex h-full max-w-[1440px] items-center gap-4 px-3 sm:px-6">
        <IntentLink
          href="/"
          aria-label="Fieldcut home"
          className="press text-text flex min-h-11 shrink-0 items-center gap-2.5 text-[18px] font-semibold tracking-[-0.02em]"
        >
          <Logo className="size-[22px]" />
          <span className={signedIn ? "max-sm:sr-only" : ""}>Fieldcut</span>
        </IntentLink>
        {pathname === "/consent" ? null : (
          <div className="no-scrollbar fade-x text-nav ml-auto flex min-w-0 items-center gap-[clamp(14px,2vw,28px)] overflow-x-auto">
            {entries(pathname, signedIn).map((entry) => (
              <IntentLink
                key={entry.key}
                href={entry.href}
                aria-current={entry.current ? "page" : undefined}
                className={`${LINK} ${entry.current ? "text-white" : ""} ${signedIn ? "" : "max-sm:hidden"}`}
              >
                {entry.label}
                {entry.key === "create" && <Pending />}
              </IntentLink>
            ))}
            {signedIn ? (
              <SignOut className={`${LINK} cursor-pointer data-disabled:opacity-60 data-pending:opacity-60`}>
                Sign out
              </SignOut>
            ) : null}
            {signedIn ? null : (
              <>
                <a
                  href="https://github.com/udit19199/fieldcut"
                  target="_blank"
                  rel="noreferrer"
                  className={LINK}
                >
                  Docs
                  <span className="[&>svg]:size-3">
                    <IconArrowUpRight />
                  </span>
                </a>
                <IntentLink href="/signin" className={LINK}>
                  Sign in
                </IntentLink>
                <IntentLink href="/signup" className={`${LINK} text-white`}>
                  Sign up
                </IntentLink>
              </>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}
