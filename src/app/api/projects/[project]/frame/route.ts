import { requireSession } from "@/lib/server/auth";
import { fail, HttpError } from "@/lib/server/http";
import { getProject } from "@/lib/server/projects";
import { readFrame } from "@/lib/server/workspace";

export async function GET(
  req: Request,
  ctx: RouteContext<"/api/projects/[project]/frame">,
): Promise<Response> {
  const { project } = await ctx.params;
  try {
    getProject((await requireSession(req)).user.id, project);
  } catch (error) {
    return error instanceof HttpError ? fail(error.status, error.message) : fail(500, "The request failed.");
  }
  const frame = await readFrame(project);
  return frame
    ? new Response(new Uint8Array(frame), {
        headers: { "content-type": "image/jpeg", "cache-control": "no-store" },
      })
    : fail(404, "No frame yet.");
}
