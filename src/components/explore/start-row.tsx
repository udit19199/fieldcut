import Link from "next/link";
import type { ReactNode } from "react";
import { MODELS } from "@/lib/models";
import { IconArrowRight, IconScissors, IconSpark, IconUpload } from "../icons";

const ENTRIES: { href: string; title: string; line: string; icon: ReactNode }[] = [
  {
    href: "/create",
    title: "Generate a shot",
    line: `${MODELS.length} video and image models, each priced before you generate`,
    icon: <IconSpark />,
  },
  {
    href: "/edit?sample=car-fragrance",
    title: "Edit by instruction",
    line: "An open model drives FilmCraft and shows each tool call",
    icon: <IconScissors />,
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
    <ul className="grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-3">
      {ENTRIES.map((entry) => (
        <li key={entry.href}>
          <Link
            href={entry.href}
            className="press-soft group card flex h-full items-start gap-3 rounded-xl px-4 py-3 hover:bg-raised md:py-4"
          >
            <span className="mt-px text-muted group-hover:text-text">{entry.icon}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-body font-medium">{entry.title}</span>
              <span className="text-meta text-faint max-md:hidden">{entry.line}</span>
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
