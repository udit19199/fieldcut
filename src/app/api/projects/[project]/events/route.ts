import { requireSession } from "@/lib/server/auth";
import { fail, HttpError } from "@/lib/server/http";
import { getProject, ownsProject, projectEvents } from "@/lib/server/projects";

const POLL_MS = 1000;

export async function GET(
  req: Request,
  ctx: RouteContext<"/api/projects/[project]/events">,
): Promise<Response> {
  const { project } = await ctx.params;
  let userId: string;
  try {
    userId = (await requireSession(req)).user.id;
    getProject(userId, project);
  } catch (error) {
    return error instanceof HttpError ? fail(error.status, error.message) : fail(500, "The request failed.");
  }
  const encoder = new TextEncoder();
  const from = req.headers.get("last-event-id") ?? new URL(req.url).searchParams.get("after") ?? "0";
  let after = /^\d{1,12}$/.test(from) ? Number(from) : 0;
  const stream = new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode(": open\n\n"));
      while (!req.signal.aborted && ownsProject(userId, project)) {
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
