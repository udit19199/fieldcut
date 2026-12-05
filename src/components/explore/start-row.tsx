import Link from "next/link";
import type { ReactNode } from "react";
import { MODELS } from "@/lib/models";
import { IconArrowRight, IconHooks, IconScissors, IconSpark, IconUpload } from "../icons";

const ENTRIES: { href: string; title: string; line: string; icon: ReactNode }[] = [
  {
    href: "/create",
    title: "Generate a shot",
    line: `${MODELS.length} video and image models, priced before you press Generate`,
    icon: <IconSpark />,
  },
  {
    href: "/edit?sample=car-fragrance",
    title: "Edit by instruction",
    line: "An open model drives FilmCraft and shows every tool call",
    icon: <IconScissors />,
  },
  {
    href: "/edit?sample=car-fragrance&tab=hooks",
    title: "Hook Lab",
    line: "Three first-3-second openings, cut, previewed and ranked",
    icon: <IconHooks />,
  },
  {
    href: "/library",
    title: "Bring your own clip",
    line: "Upload a video and edit it the same way",
    icon: <IconUpload />,
  },
];

export function StartRow() {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {ENTRIES.map((entry) => (
        <li key={entry.href}>
          <Link
            href={entry.href}
            className="press-soft group card flex h-full items-start gap-3 rounded-xl p-4 hover:bg-raised"
          >
            <span className="mt-px text-muted group-hover:text-text">{entry.icon}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-body font-medium">{entry.title}</span>
              <span className="text-meta text-faint">{entry.line}</span>
            </span>
            <span className="mt-0.5 text-faint opacity-0 transition-opacity duration-(--duration-exit) group-hover:opacity-100">
              <IconArrowRight size={16} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
