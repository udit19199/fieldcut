import type { JsonObject, JsonValue } from "@/lib/contract";
import { isObject } from "@/lib/filmcraft/args";
import type { Media, Shot, StoryMedia, StoryPlan } from "@/lib/studio";
import { STORY_SIZE } from "@/lib/studio";

import { falRun, type ImageOutput, type VideoOutput } from "./fal";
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

const planUsd = (shots: number, chars: number) =>
  (1 + shots) * PRICES.imageUsd + HOOK_S * PRICES.hookUsdPerS + (chars / 1000) * PRICES.voiceUsdPer1kChars;

export const MAX_STORY_USD = planUsd(MAX_SHOTS, MAX_VOICE_CHARS);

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

const objectOf = (value: JsonValue | undefined): JsonObject => (isObject(value) ? value : {});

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

type Run = <T>(endpoint: string, input: JsonObject) => Promise<T>;

async function image(prompt: string, run: Run): Promise<string> {
  const { images } = await run<ImageOutput>(IMAGE, {
    prompt,
    image_size: STORY_SIZE,
    num_inference_steps: 4,
    num_images: 1,
  });
  const [first] = images;
  if (!first) {
    throw new UpstreamError(502, "fal.ai finished without an image.");
  }
  return first.url;
}

async function hookClip(
  { picture, motion }: StoryPlan["hook"],
  run: Run,
  signal: AbortSignal,
): Promise<Media> {
  const { video } = await run<VideoOutput>(HOOK, {
    prompt: motion,
    image_url: await image(picture, run),
    resolution: "540p",
    duration: HOOK_S,
  });
  return await download(video.url, signal);
}

async function voiceover(text: string, run: Run, signal: AbortSignal): Promise<Media> {
  const { audio } = await run<AudioOutput>(VOICE, { prompt: text, voice: "af_heart" });
  return await download(audio.url, signal);
}

export const storyCostUsd = (plan: StoryPlan): number =>
  Math.round(planUsd(plan.shots.length, plan.voiceover.length) * 10_000) / 10_000;

export async function renderStory(plan: StoryPlan, key: string): Promise<StoryMedia> {
  const stop = new AbortController();
  const run: Run = (endpoint, input) => falRun(endpoint, input, key, stop.signal);
  const [hook, shots, voice] = await Promise.all([
    hookClip(plan.hook, run, stop.signal),
    Promise.all(
      plan.shots.map(async ({ picture, caption, seconds }) => ({
        caption,
        seconds,
        media: await download(await image(picture, run), stop.signal),
      })),
    ),
    voiceover(plan.voiceover, run, stop.signal),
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
