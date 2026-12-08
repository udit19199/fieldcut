import type { Story } from "../contract";
import type { Engine } from "./engine";
import { runCall } from "./tools";
import { TICKS_PER_SECOND } from "./types";

const FPS = 30;
const TAIL_S = 0.5;
const PUSH_IN = { from: 100, to: 112 };
const CAPTION_SIZE = 6;

type Planned = { seconds: number; limitS: number };

const toFrames = (seconds: number): number => Math.round(seconds * FPS);

export const fitShots = <T extends Planned>(shots: T[], totalS: number): (T & { lengthS: number })[] => {
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const scale = totalS / sum(shots.map((shot) => shot.seconds));
  const scaled = shots.map((shot) => ({ shot, s: Math.min(shot.seconds * scale, shot.limitS) }));
  const free = scaled.filter(({ shot, s }) => s < shot.limitS);
  const stretch = 1 + (totalS - sum(scaled.map(({ s }) => s))) / sum(free.map(({ s }) => s));
  let at = 0;
  return scaled.map(({ shot, s }) => {
    const start = toFrames(at);
    at += s < shot.limitS ? s * stretch : s;
    return { ...shot, lengthS: (toFrames(at) - start) / FPS };
  });
};

const importOne = async (engine: Engine, win: Window, blob: Blob, name: string): Promise<number> => {
  const file = new win.File([blob], `${name}.${blob.type.split("/")[1]?.replace(/^x-/, "")}`, {
    type: blob.type,
  });
  const imported = await engine.api.importFiles([file]);
  const [item] = imported.items;
  if (item === undefined) {
    throw new Error(`FilmCraft could not import ${file.name}: ${imported.errors.join("; ")}`);
  }
  return item;
};

export const buildStory = async (
  engine: Engine,
  win: Window,
  { name, width, height, shots, voice }: Story,
): Promise<void> => {
  const voiceItem = await importOne(engine, win, voice, "voice");
  const planned = [];
  for (const [i, shot] of shots.entries()) {
    const item = await importOne(engine, win, shot.media, `shot-${i + 1}`);
    const video = shot.media.type.startsWith("video/");
    planned.push({
      item,
      video,
      caption: shot.caption,
      seconds: shot.seconds,
      limitS: video ? await engine.mediaDurationS(item, FPS) : Number.POSITIVE_INFINITY,
    });
  }
  await engine.call("file.newSequence", { name, width, height, fps: FPS });
  await engine.call("timeline.place", { item: voiceItem, track: "A1", seconds: 0 });
  const voiceS = (await engine.sequence()).duration / TICKS_PER_SECOND;
  const placed: { clip: number; still: boolean; caption: string; startS: number; endS: number }[] = [];
  let at = 0;
  for (const { item, video, caption, lengthS } of fitShots(planned, voiceS + TAIL_S)) {
    const { clips } = await engine.call("timeline.place", {
      item,
      track: "V1",
      seconds: at,
      duration: { seconds: lengthS },
      audio: false,
    });
    placed.push(...clips.map((clip) => ({ clip, still: !video, caption, startS: at, endS: at + lengthS })));
    at += lengthS;
  }
  await engine.call("clip.fillFrame", { clips: placed.map(({ clip }) => clip) });
  for (const [i, { clip, still, caption, startS, endS }] of placed.entries()) {
    if (still) {
      const [zoom, end_zoom] = i % 2 ? [PUSH_IN.from, PUSH_IN.to] : [PUSH_IN.to, PUSH_IN.from];
      await runCall(engine, { tool: "zoom", args: { clip, zoom, end_zoom } });
    }
    await runCall(engine, {
      tool: "add_text",
      args: { text: caption, start_s: startS, end_s: endS, position: "bottom", size: CAPTION_SIZE },
    });
  }
};
