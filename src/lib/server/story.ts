import type { JsonObject, JsonValue } from "@/lib/contract";
import { isObject } from "@/lib/filmcraft/args";
import type { Media, Shot, StoryMedia, StoryPlan } from "@/lib/studio";
import { STORY_SIZE } from "@/lib/studio";

import { falRun, type ImageOutput, type VideoOutput } from "./fal";
import { parseJson, UpstreamError } from "./http";
import { complete } from "./llm";
import { siteAvailable, spendSiteDaily } from "./rate-limit";

const IMAGE = "fal-ai/flux/schnell";
const HOOK = "pixverse/v6/image-to-video";
const VOICE = "fal-ai/kokoro/american-english";
const HOOK_S = 5;
const WORDS_PER_S = 2.5;
const DOWNLOAD_MS = 60_000;

const SPEND = "fal:usd";
const MAX_SHOTS = 5;
const MAX_VOICE_CHARS = 1200;
const USD_UNITS = 10_000;

const PRICES = { imageUsd: 0.003, hookUsdPerS: 0.035, voiceUsdPer1kChars: 0.02 };

const budgetUsd = () => Number(process.env.FAL_DAILY_BUDGET_USD || 5);

export const budgetMessage = () =>
  `Fieldcut reached today's video budget of $${budgetUsd()}. Try again tomorrow.`;

const planUsd = (shots: number, chars: number) =>
  (1 + shots) * PRICES.imageUsd + HOOK_S * PRICES.hookUsdPerS + (chars / 1000) * PRICES.voiceUsdPer1kChars;

const MAX_PLAN_USD = planUsd(MAX_SHOTS, MAX_VOICE_CHARS);

export const budgetLeft = (): boolean =>
  siteAvailable(SPEND, Math.round((budgetUsd() - MAX_PLAN_USD) * USD_UNITS));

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

async function planStory(idea: string, seconds: number, session: string): Promise<StoryPlan> {
  const reply = await complete({
    model: "deepseek-v4.1-flash",
    session,
    tools: [],
    messages: [
      { role: "system", content: plannerPrompt(seconds) },
      { role: "user", content: idea },
    ],
  });
  return parsePlan(reply.message.content ?? "");
}

async function download(url: string, signal: AbortSignal): Promise<Media> {
  const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(DOWNLOAD_MS)]) }).catch(
    () => {
      throw new UpstreamError(502, "Could not download generated media from fal.ai.");
    },
  );
  if (!res.ok) {
    throw new UpstreamError(502, `Could not download generated media (${res.status}).`);
  }
  return {
    base64: Buffer.from(await res.arrayBuffer()).toString("base64"),
    type: res.headers.get("content-type") ?? "application/octet-stream",
  };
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

const falCostUsd = (plan: StoryPlan): number =>
  Math.round(planUsd(plan.shots.length, plan.voiceover.length) * USD_UNITS) / USD_UNITS;

export async function makeStory(
  idea: string,
  seconds: number,
  key: string,
  session: string,
): Promise<StoryMedia> {
  const plan = await planStory(idea, seconds, session);
  const cost = falCostUsd(plan);
  if (!spendSiteDaily(SPEND, Math.round(cost * USD_UNITS), Math.round(budgetUsd() * USD_UNITS))) {
    throw new UpstreamError(429, budgetMessage());
  }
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
    falCostUsd: cost,
  };
}
