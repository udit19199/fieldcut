import type { FalSubmitRequest, FalSubmitResponse } from "@/lib/contract";
import { maxPriceUsd } from "@/lib/models";

import { accountFalKey, falSubmit } from "./fal";
import { HttpError } from "./http";
import { takeWindow } from "./rate-limit";
import { refund, reserve, settle } from "./spend";
import { findModel } from "./validate";

const PAID_PER_MINUTE = 10;

export async function generate(userId: string, req: FalSubmitRequest): Promise<FalSubmitResponse> {
  const key = accountFalKey(userId);
  if (!takeWindow("paid", userId, PAID_PER_MINUTE, 60_000)) {
    throw new HttpError(
      429,
      `Fieldcut starts at most ${PAID_PER_MINUTE} paid jobs a minute per account. Wait a minute and retry.`,
    );
  }
  const model = findModel(req.modelId);
  const price = maxPriceUsd(model, req.input) * (req.variations ?? 1);
  const spend = reserve(userId, "generate", `${model.id} ${req.input.prompt}`, price);
  return await falSubmit(req, key).then(
    (reply) => {
      settle(spend, price * (1 - (reply.failed ?? 0) / (req.variations ?? 1)));
      return reply;
    },
    (error: Error) => {
      refund(spend);
      throw error;
    },
  );
}
