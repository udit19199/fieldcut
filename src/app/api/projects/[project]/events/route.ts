import { requireSession } from "@/lib/server/auth";
import { fail, HttpError } from "@/lib/server/http";
import { getProject, projectEvents, watchProject } from "@/lib/server/projects";

const WATCH_CAP = 4;

declare global {
  var watchStreams: Map<string, number> | undefined;
}

globalThis.watchStreams ??= new Map();
const streams = globalThis.watchStreams;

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
  const open = streams.get(userId) ?? 0;
  if (open >= WATCH_CAP) {
    return new Response("Too many watch streams are open. Close one and try again.", {
      status: 429,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  streams.set(userId, open + 1);
  const encoder = new TextEncoder();
  const from = req.headers.get("last-event-id") ?? new URL(req.url).searchParams.get("after") ?? "0";
  let after = /^\d{1,12}$/.test(from) ? Number(from) : 0;
  let finish = () => {};
  const stream = new ReadableStream({
    start(controller) {
      let done = false;
      controller.enqueue(encoder.encode(": open\n\n"));
      const flush = () => {
        for (const event of projectEvents(project, after)) {
          after = event.seq;
          controller.enqueue(encoder.encode(`id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`));
        }
      };
      const unwatch = watchProject(project, flush);
      finish = () => {
        if (done) return;
        done = true;
        unwatch();
        const left = (streams.get(userId) ?? 1) - 1;
        if (left > 0) streams.set(userId, left);
        else streams.delete(userId);
      };
      req.signal.addEventListener(
        "abort",
        () => {
          if (!done) controller.close();
          finish();
        },
        { once: true },
      );
      flush();
    },
    cancel() {
      finish();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" },
  });
}
