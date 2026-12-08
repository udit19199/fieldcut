import { fail } from "@/lib/server/http";
import { SESSION_PATTERN } from "@/lib/server/relay";
import { readExport } from "@/lib/server/studio";

export async function GET(_req: Request, ctx: RouteContext<"/api/studio/[session]">): Promise<Response> {
  const { session } = await ctx.params;
  if (!SESSION_PATTERN.test(session)) {
    return fail(404, "Unknown video.");
  }
  return await readExport(session).then(
    (video) =>
      new Response(new Uint8Array(video), {
        headers: { "content-type": "video/mp4", "cache-control": "no-store" },
      }),
    () => fail(404, "This project has no exported video yet."),
  );
}
