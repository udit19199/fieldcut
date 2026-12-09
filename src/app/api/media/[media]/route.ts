import { fail } from "@/lib/server/http";
import { publicMedia } from "@/lib/server/media";

export async function GET(_req: Request, ctx: RouteContext<"/api/media/[media]">): Promise<Response> {
  const found = await publicMedia((await ctx.params).media);
  return found
    ? new Response(new Uint8Array(found.bytes), {
        headers: {
          "content-type": found.type,
          "cache-control": "private, max-age=3600",
          "x-content-type-options": "nosniff",
          "content-security-policy": "default-src 'none'; sandbox",
        },
      })
    : fail(404, "There is no media at this address.");
}
