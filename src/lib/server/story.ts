import type { JsonObject, JsonValue } from "@/lib/contract";
import type { Media, Shot, StoryMedia, StoryPlan } from "@/lib/studio";
import { STORY_SIZE } from "@/lib/studio";

import { falRun } from "./fal";
import { parseJson, UpstreamError } from "./http";
import { complete } from "./llm";
import { safeFetch } from "./net";

const IMAGE = "fal-ai/flux/schnell";
const HOOK = "pixverse/v6/image-to-video";
const VOICE = "fal-ai/kokoro/american-english";
const HOOK_S = 5;
const WORDS_PER_S = 2.5;
const MEDIA_LIMITS = { maxBytes: 100_000_000, types: /^(image|video|audio)\//, timeoutMs: 60_000 };

const MAX_SHOTS = 5;
const MAX_VOICE_CHARS = 1200;

const PRICES = { imageUsd: 0.003, hookUsdPerS: 0.035, voiceUsdPer1kChars: 0.02 };

export const MAX_STORY_USD =
  (1 + MAX_SHOTS) * PRICES.imageUsd +
  HOOK_S * PRICES.hookUsdPerS +
  (MAX_VOICE_CHARS / 1000) * PRICES.voiceUsdPer1kChars;

type ImageOutput = { images: { url: string }[] };
type VideoOutput = { video: { url: string } };
type AudioOutput = { audio: { url: string } };

const plannerPrompt = (seconds: number) =>
  [
    "You plan short vertical social videos from an idea or a post.",
    'Reply with JSON only: {"title": string, "voiceover": string, "hook": {"picture": string, "caption": string, "seconds": number, "motion": string}, "shots": [{"picture": string, "caption": string, "seconds": number}]}.',
    `The video is about ${seconds} seconds. voiceover is what a narrator says, about ${Math.round(seconds * WORDS_PER_S)} words of plain spoken English with no stage directions.`,
    "hook is the opening shot, 2 to 4 seconds, the most arresting picture. motion is one sentence on how the camera and subject move in it.",
    `shots are the 2 to 5 shots after the hook; all seconds together add up to about ${seconds}.`,
    "picture is a detailed prompt for a vertical photo with no text, logos or captions in it.",
    "caption is at most 5 words and 28 characters, shown on screen during that shot.",
  ].join("\n");

const isText = (value: JsonValue | undefined): value is string =>
  typeof value === "string" && value.trim() !== "";

const objectOf = (value: JsonValue | undefined): JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value : {};

const shotOf = (value: JsonValue | undefined): Shot | null => {
  const { picture, caption, seconds } = objectOf(value);
  return isText(picture) && isText(caption) && typeof seconds === "number" && seconds > 0
    ? { picture, caption, seconds }
    : null;
};

export function parsePlan(text: string): StoryPlan {
  const plan = objectOf(parseJson<JsonValue>(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
  const hook = shotOf(plan.hook);
  const motion = objectOf(plan.hook).motion;
  const raw = Array.isArray(plan.shots) ? plan.shots : [];
  const shots = raw.flatMap((value) => shotOf(value) ?? []);
  if (
    !isText(plan.title) ||
    !isText(plan.voiceover) ||
    !hook ||
    !isText(motion) ||
    shots.length < 2 ||
    plan.voiceover.length > MAX_VOICE_CHARS ||
    shots.length > MAX_SHOTS ||
    shots.length !== raw.length
  ) {
    throw new UpstreamError(502, "The planner returned an unusable plan. Try again.");
  }
  return { title: plan.title, voiceover: plan.voiceover, hook: { ...hook, motion }, shots };
}

export async function planStory(
  idea: string,
  seconds: number,
  session: string,
  llm: string | null,
): Promise<StoryPlan> {
  const reply = await complete({
    model: "deepseek-v4.1-flash",
    session,
    ...(llm ? { userKey: llm } : {}),
    tools: [],
    messages: [
      { role: "system", content: plannerPrompt(seconds) },
      { role: "user", content: idea },
    ],
  });
  return parsePlan(reply.message.content ?? "");
}

async function download(url: string, signal: AbortSignal): Promise<Media> {
  const { bytes, type } = await safeFetch(url, MEDIA_LIMITS, signal);
  return { base64: bytes.toString("base64"), type };
}

async function image(prompt: string, key: string, signal: AbortSignal): Promise<string> {
  const { images } = await falRun<ImageOutput>(
    IMAGE,
    { prompt, image_size: STORY_SIZE, num_inference_steps: 4, num_images: 1 },
    key,
    signal,
  );
  const [first] = images;
  if (!first) {
    throw new UpstreamError(502, "fal.ai finished without an image.");
  }
  return first.url;
}

async function hookClip(
  { picture, motion }: StoryPlan["hook"],
  key: string,
  signal: AbortSignal,
): Promise<Media> {
  const { video } = await falRun<VideoOutput>(
    HOOK,
    { prompt: motion, image_url: await image(picture, key, signal), resolution: "540p", duration: HOOK_S },
    key,
    signal,
  );
  return await download(video.url, signal);
}

async function voiceover(text: string, key: string, signal: AbortSignal): Promise<Media> {
  const { audio } = await falRun<AudioOutput>(VOICE, { prompt: text, voice: "af_heart" }, key, signal);
  return await download(audio.url, signal);
}

export const storyCostUsd = (plan: StoryPlan): number =>
  Math.round(
    ((1 + plan.shots.length) * PRICES.imageUsd +
      HOOK_S * PRICES.hookUsdPerS +
      (plan.voiceover.length / 1000) * PRICES.voiceUsdPer1kChars) *
      10_000,
  ) / 10_000;

export async function renderStory(plan: StoryPlan, key: string): Promise<StoryMedia> {
  const stop = new AbortController();
  const [hook, shots, voice] = await Promise.all([
    hookClip(plan.hook, key, stop.signal),
    Promise.all(
      plan.shots.map(async ({ picture, caption, seconds }) => ({
        caption,
        seconds,
        media: await download(await image(picture, key, stop.signal), stop.signal),
      })),
    ),
    voiceover(plan.voiceover, key, stop.signal),
  ]).catch((error: Error) => {
    stop.abort();
    throw error;
  });
  return {
    title: plan.title,
    voiceover: plan.voiceover,
    voice,
    shots: [{ caption: plan.hook.caption, seconds: plan.hook.seconds, media: hook }, ...shots],
    falCostUsd: storyCostUsd(plan),
  };
}
