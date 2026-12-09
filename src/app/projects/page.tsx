import type { Metadata } from "next";
import Link from "next/link";

import { requirePageUser } from "@/lib/server/page-auth";
import { listProjects } from "@/lib/server/projects";

export const metadata: Metadata = { title: "Projects" };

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
                className="card press hover:border-line-strong flex items-center gap-3 rounded-md px-3 py-2"
              >
                <span className="text-meta text-text min-w-0 flex-1 truncate">{project.name}</span>
                <span className="text-tag text-muted tnum">
                  {project.revision === null ? "new" : `rev ${project.revision}`} ·{" "}
                  {new Date(project.active_at ?? project.created_at).toLocaleString()}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-meta text-muted">
          No projects yet. Ask your agent to make a video; it shows up here while it works.
        </p>
      )}
    </div>
  );
}
