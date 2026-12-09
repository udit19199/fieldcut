import { requireSession } from "@/lib/server/auth";
import { generate } from "@/lib/server/generate";
import { assertSameOrigin, handle, readJson } from "@/lib/server/http";
import { idempotencyKey, remember } from "@/lib/server/idempotency";
import { checkGenInput, checkRegenerate, findModel } from "@/lib/server/validate";

const MODEL_ID = "wan-3-i2v";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { user } = await requireSession(req);
  const body = checkRegenerate(await readJson<unknown>(req, 4_000_000));
  const model = findModel(MODEL_ID);
  const input = checkGenInput(model, {
    prompt: `${body.originalPrompt}\n${body.editSummary}`,
    durationS: body.durationS,
    aspect: body.aspect,
    resolution: body.resolution,
    imageUrl: body.referenceImage,
  });
  const id = idempotencyKey(req);
  if (id) {
    return await remember(
      `regenerate:${user.id}:${id}`,
      async () => await generate(user.id, { modelId: model.id, input }),
    );
  }
  return await generate(user.id, { modelId: model.id, input });
});
