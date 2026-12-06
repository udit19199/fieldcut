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
    <ul className="no-scrollbar -mx-4 -my-1 flex gap-2 overflow-x-auto px-4 py-1 md:mx-0 md:my-0 md:py-0 md:grid md:grid-cols-3 md:gap-3 md:overflow-visible md:px-0">
      {ENTRIES.map((entry) => (
        <li key={entry.href} className="shrink-0">
          <Link
            href={entry.href}
            className="press-soft group card flex h-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 whitespace-nowrap hover:bg-raised md:gap-3 md:px-4 md:py-3"
          >
            <span className="text-muted group-hover:text-text">{entry.icon}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-label font-medium">{entry.title}</span>
              <span className="truncate text-meta text-faint max-md:hidden">{entry.line}</span>
            </span>
            <span className="text-faint opacity-0 transition-opacity duration-(--duration-exit) group-hover:opacity-100">
              <IconArrowRight size={16} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
