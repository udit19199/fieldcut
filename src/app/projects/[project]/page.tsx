import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { WatchView } from "@/components/projects/watch-view";
import { HttpError } from "@/lib/server/http";
import { requirePageUser } from "@/lib/server/page-auth";
import { getProject, projectEvents } from "@/lib/server/projects";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: PageProps<"/projects/[project]">) {
  const { user } = await requirePageUser();
  const { project: id } = await params;
  const project = await Promise.resolve()
    .then(() => getProject(user.id, id))
    .catch((error: Error) => {
      if (error instanceof HttpError) {
        notFound();
      }
      throw error;
    });
  return (
    <WatchView
      key={project.id}
      project={project.id}
      name={project.name}
      initial={projectEvents(project.id)}
    />
  );
}
