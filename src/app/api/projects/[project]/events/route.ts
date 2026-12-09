import { requireSession } from "@/lib/server/auth";
import { fail, HttpError } from "@/lib/server/http";
import { getProject, projectEvents } from "@/lib/server/projects";

const POLL_MS = 1000;

export async function GET(
  req: Request,
  ctx: RouteContext<"/api/projects/[project]/events">,
): Promise<Response> {
  const { project } = await ctx.params;
  try {
    getProject((await requireSession(req)).user.id, project);
  } catch (error) {
    return error instanceof HttpError ? fail(error.status, error.message) : fail(500, "The request failed.");
  }
  const encoder = new TextEncoder();
  let after = Number(new URL(req.url).searchParams.get("after") ?? 0);
  const stream = new ReadableStream({
    async start(controller) {
      while (!req.signal.aborted) {
        const events = projectEvents(project, after);
        for (const event of events) {
          after = event.seq;
          controller.enqueue(encoder.encode(`id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`));
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" },
  });
}
