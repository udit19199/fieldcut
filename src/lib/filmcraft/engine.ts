import type { ClipEffects, TimelineClip, TimelineState } from "../contract";
import {
  type FilmcraftApi,
  type Job,
  type RawItem,
  type RawParam,
  type RawSequence,
  type RawTrack,
  TICKS_PER_SECOND,
} from "./types";

export const errorText = (e: unknown): string =>
  typeof e === "object" && e !== null && "message" in e ? String(e.message) : String(e);

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export const toTicks = (seconds: number): number => Math.round(seconds * TICKS_PER_SECOND);

const round3 = (n: number): number => Math.round(n * 1000) / 1000;

const seconds = (ticks: number): number => round3(ticks / TICKS_PER_SECOND);

export const isTitle = (item: RawItem): boolean => item.effects.some((e) => e.effect === "graphic_text");

export const effectParam = (item: RawItem, effect: string, name: string): RawParam | undefined =>
  item.effects.find((e) => e.effect === effect)?.params[name];

export const floatValue = (p: RawParam | undefined): number | undefined => {
  const m = p === undefined ? null : /^Float\((.+)\)$/.exec(p.value);
  return m === null ? undefined : Number(m[1]);
};

export const vecValue = (p: RawParam | undefined): { x: number; y: number } | undefined => {
  const m = p === undefined ? null : /x: (\S+), y: (\S+) /.exec(p.value);
  return m === null ? undefined : { x: Number(m[1]), y: Number(m[2]) };
};

export type Located = { item: RawItem; track: RawTrack; kind: "video" | "audio" | "title" };

export const frameRate = (s: RawSequence): number => s.settings.frame_rate.num / s.settings.frame_rate.den;

export const locate = (s: RawSequence, id: number): Located => {
  for (const track of s.video) {
    const item = track.items.find((i) => i.clip === id);
    if (item) return { item, track, kind: isTitle(item) ? "title" : "video" };
  }
  for (const track of s.audio) {
    const item = track.items.find((i) => i.clip === id);
    if (item) return { item, track, kind: "audio" };
  }
  throw new Error(`there is no clip with id ${id}; call get_timeline to see the valid ids`);
};

export const audioOf = (s: RawSequence, video: RawItem): RawItem | undefined =>
  video.link === null ? undefined : s.audio.flatMap((t) => t.items).find((i) => i.link === video.link);

export const videoClips = (s: RawSequence): RawItem[] =>
  s.video.flatMap((t) => t.items).filter((i) => !isTitle(i));

export const fillScale = (s: RawSequence, item: RawItem): number => {
  const anchor = vecValue(effectParam(item, "motion", "anchor"));
  if (anchor === undefined) return 100;
  return Math.max(s.settings.width / (anchor.x * 2), s.settings.height / (anchor.y * 2)) * 100;
};

const GRADE_DEFAULTS: Record<string, number> = {
  exposure: 0,
  contrast: 0,
  saturation: 100,
  temperature: 0,
  tint: 0,
};

const clipEffects = (s: RawSequence, item: RawItem, audio: boolean): ClipEffects | undefined => {
  const out: ClipEffects = { clip: item.clip };
  if (audio) {
    if (item.gainDb !== 0) out.gainDb = item.gainDb;
    if ((effectParam(item, "volume", "level")?.keyframes ?? 0) > 0) out.levelAnimated = true;
  } else {
    const scale = floatValue(effectParam(item, "motion", "scale"));
    const zoom = scale === undefined ? 100 : Math.round((scale / fillScale(s, item)) * 1000) / 10;
    if (zoom !== 100) out.zoomPercent = zoom;
    if ((effectParam(item, "motion", "scale")?.keyframes ?? 0) > 0) out.zoomAnimated = true;
    if ((effectParam(item, "opacity", "opacity")?.keyframes ?? 0) > 0) out.opacityAnimated = true;
    const grade: Record<string, number> = {};
    for (const [name, base] of Object.entries(GRADE_DEFAULTS)) {
      const v = floatValue(effectParam(item, "lumetri", name));
      if (v !== undefined && v !== base) grade[name] = round3(v);
    }
    if (Object.keys(grade).length > 0) out.grade = grade;
  }
  return Object.keys(out).length > 1 ? out : undefined;
};

const toClip = (item: RawItem, track: string): TimelineClip => ({
  id: item.clip,
  track,
  name: item.name,
  startS: seconds(item.start),
  endS: seconds(item.end),
  sourceInS: seconds(item.sourceIn),
  speed: item.speed,
});

const collect = (tracks: RawTrack[], keep: (i: RawItem) => boolean): TimelineClip[] =>
  tracks
    .flatMap((t) => t.items.filter(keep).map((i) => toClip(i, t.name)))
    .sort((a, b) => a.startS - b.startS || a.id - b.id);

export class Engine {
  constructor(readonly api: FilmcraftApi) {}

  call<T = unknown>(command: string, params: Record<string, unknown> = {}): Promise<T> {
    return this.api.execute(command, params) as Promise<T>;
  }

  ask<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    return this.api.request(method, params) as Promise<T>;
  }

  sequence(): Promise<RawSequence> {
    return this.call<RawSequence>("sequence.inspect");
  }

  async undoDepth(): Promise<number> {
    return (await this.call<{ undo: string[] }>("history.list")).undo.length;
  }

  async waitForJob(id: number, onProgress: (fraction: number) => void = () => undefined): Promise<Job> {
    for (;;) {
      const job = (await this.call<Job[]>("jobs.list")).find((j) => j.id === id);
      if (job === undefined) throw new Error(`job ${id} disappeared`);
      onProgress(job.progress);
      if (job.finished) {
        if (!job.status.toLowerCase().startsWith("done")) throw new Error(job.status);
        return job;
      }
      await sleep(40);
    }
  }

  async mediaDurationS(itemId: number, fps: number): Promise<number> {
    const rows = (
      await this.call<{ rows: { item: number; cells: Record<string, string> }[] }>("project.items", {
        recursive: true,
      })
    ).rows;
    const text = rows.find((r) => r.item === itemId)?.cells["Media Duration"];
    const parts = text?.split(":").map(Number);
    if (parts === undefined || parts.length !== 4 || parts.some(Number.isNaN)) {
      throw new Error(`cannot read the media duration of item ${itemId}`);
    }
    const [h = 0, m = 0, sec = 0, f = 0] = parts;
    return h * 3600 + m * 60 + sec + f / fps;
  }

  async closeGaps(clipId: number): Promise<void> {
    for (let pass = 0; pass < 100; pass++) {
      const s = await this.sequence();
      const track = locate(s, clipId).track;
      const items = track.items.filter((i) => !isTitle(i)).sort((a, b) => a.start - b.start);
      let cursor = 0;
      let gap: [number, number] | undefined;
      for (const i of items) {
        if (i.start > cursor) {
          gap = [cursor, i.start];
          break;
        }
        cursor = Math.max(cursor, i.end);
      }
      if (gap === undefined) return;
      await this.call("sequence.closeGap", { track: track.id, time: Math.round((gap[0] + gap[1]) / 2) });
    }
  }

  async state(): Promise<TimelineState> {
    const s = await this.sequence();
    const titleItems = s.video.flatMap((t) => t.items).filter(isTitle);
    const titles = await Promise.all(
      titleItems.map(async (i) => {
        const g = await this.call<{ layers: { text?: string }[] }>("graphics.list", { clip: i.clip });
        return {
          id: i.clip,
          text: g.layers.map((l) => l.text ?? "").join("\n"),
          startS: seconds(i.start),
          endS: seconds(i.end),
        };
      }),
    );
    const effects = [
      ...s.video.flatMap((t) => t.items.filter((i) => !isTitle(i)).map((i) => clipEffects(s, i, false))),
      ...s.audio.flatMap((t) => t.items.map((i) => clipEffects(s, i, true))),
    ].filter((e): e is ClipEffects => e !== undefined);
    const transitions = [...s.video, ...s.audio].flatMap((t) =>
      t.transitions.map((x) => ({
        track: t.name,
        kind: x.effect,
        startS: seconds(x.start),
        durationS: seconds(x.duration),
        fromClip: x.from,
        toClip: x.to,
      })),
    );
    return {
      durationS: seconds(s.duration),
      fps: round3(frameRate(s)),
      width: s.settings.width,
      height: s.settings.height,
      video: collect(s.video, (i) => !isTitle(i)),
      audio: collect(s.audio, () => true),
      titles: titles.sort((a, b) => a.startS - b.startS || a.id - b.id),
      effects,
      transitions,
    };
  }
}
