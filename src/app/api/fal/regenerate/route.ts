import type { RegenerateRequest } from "@/lib/contract";
import { requireSession } from "@/lib/server/auth";
import { falKey, falSubmit } from "@/lib/server/fal";
import { handle, readJson } from "@/lib/server/http";

export const POST = handle(async (req) => {
  await requireSession(req);
  const key = falKey(req);
  const body = await readJson<RegenerateRequest>(req, 4_000_000);
  return await falSubmit(
    {
      modelId: "wan-3-i2v",
      input: {
        prompt: `${body.originalPrompt}\n${body.editSummary}`,
        durationS: body.durationS,
        aspect: body.aspect,
        resolution: body.resolution,
        imageUrl: body.referenceImage,
      },
    },
    key,
  );
});
