import { fail } from "@/lib/server/http";
import { SESSION_PATTERN } from "@/lib/server/relay";
import { readExport } from "@/lib/server/studio";

export async function GET(_req: Request, ctx: RouteContext<"/api/studio/[video]">): Promise<Response> {
  const { video } = await ctx.params;
  if (!SESSION_PATTERN.test(video)) {
    return fail(404, "There is no video at this address.");
  }
  return await readExport(video).then(
    (bytes) =>
      new Response(new Uint8Array(bytes), {
        headers: { "content-type": "video/mp4", "cache-control": "no-store" },
      }),
    () => fail(404, "There is no video at this address."),
  );
}
