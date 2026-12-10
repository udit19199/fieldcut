import type { Metadata } from "next";
import Link from "next/link";

import { Still } from "@/components/landing/scene";
import { button } from "@/components/ui";
import { FullPicture } from "@/components/ui/picture";
import { requirePageUser } from "@/lib/server/page-auth";
import { listProjects } from "@/lib/server/projects";
import { hasFrame } from "@/lib/server/workspace";

export const metadata: Metadata = { title: "Projects" };

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

function ago(value: string): string {
  const passed = Date.now() - Date.parse(value);
  const [unit, size] = UNITS.find(([, ms]) => passed >= ms) ?? ["minute", 60_000];
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-Math.floor(passed / size), unit);
}

export default async function ProjectsPage() {
  const { user } = await requirePageUser();
  const projects = listProjects(user.id);
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6 px-4 pt-6 pb-24 md:px-6">
      <h1 className="text-h1">Projects</h1>
      {projects.length ? (
        <ul className="flex flex-col gap-2">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                data-action="projects.open"
                className="card press hover:border-line-strong flex items-center gap-3 rounded-lg p-2"
              >
                <span className="well media-frame bg-raised relative aspect-video w-24 shrink-0 overflow-hidden rounded-md">
                  {hasFrame(project.id) ? (
                    <FullPicture
                      src={`/api/projects/${project.id}/frame`}
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : null}
                </span>
                <span className="text-body text-text min-w-0 flex-1 truncate">{project.name}</span>
                <span className="legend tnum shrink-0">
                  {ago(project.active_at ?? project.created_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <Still take={0} />
          <p className="text-meta text-muted">No projects yet.</p>
          <Link href="/settings/agents" className={button("primary", "sm")}>
            Connect an agent
          </Link>
        </div>
      )}
    </div>
  );
}
