import type { ClipEffects, Grade, TimelineClip, TimelineState } from "../contract";
import { GRADE_PARAMS } from "../contract";
import type {
  Commands,
  FilmcraftApi,
  Job,
  RawItem,
  RawParam,
  RawSequence,
  RawTrack,
  Requests,
} from "./types";
import { TICKS_PER_SECOND } from "./types";

export const sleep = async (ms: number): Promise<void> =>
  await new Promise((resolve) => setTimeout(resolve, ms));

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

export interface Located {
  item: RawItem;
  track: RawTrack;
  kind: "video" | "audio" | "title";
}

export const frameRate = (s: RawSequence): number => s.settings.frame_rate.num / s.settings.frame_rate.den;

export const locate = (s: RawSequence, id: number): Located => {
  for (const track of s.video) {
    const item = track.items.find((i) => i.clip === id);
    if (item) {
      return { item, track, kind: isTitle(item) ? "title" : "video" };
    }
  }
  for (const track of s.audio) {
    const item = track.items.find((i) => i.clip === id);
    if (item) {
      return { item, track, kind: "audio" };
    }
  }
  throw new Error(`there is no clip with id ${id}; call get_timeline to see the valid ids`);
};

export const audioOf = (s: RawSequence, video: RawItem): RawItem | undefined =>
  video.link === null ? undefined : s.audio.flatMap((t) => t.items).find((i) => i.link === video.link);

export const videoClips = (s: RawSequence): RawItem[] =>
  s.video.flatMap((t) => t.items).filter((i) => !isTitle(i));

export const fillScale = (s: RawSequence, item: RawItem): number => {
  const anchor = vecValue(effectParam(item, "motion", "anchor"));
  if (anchor === undefined) {
    return 100;
  }
  return Math.max(s.settings.width / (anchor.x * 2), s.settings.height / (anchor.y * 2)) * 100;
};

const GRADE_DEFAULTS: Required<Grade> = {
  exposure: 0,
  contrast: 0,
  saturation: 100,
  temperature: 0,
  tint: 0,
};

const clipEffects = (s: RawSequence, item: RawItem, audio: boolean): ClipEffects | undefined => {
  const out: ClipEffects = { clip: item.clip };
  if (audio) {
    if (item.gainDb !== 0) {
      out.gainDb = item.gainDb;
    }
    if ((effectParam(item, "volume", "level")?.keyframes ?? 0) > 0) {
      out.levelAnimated = true;
    }
  } else {
    const scale = floatValue(effectParam(item, "motion", "scale"));
    const zoom = scale === undefined ? 100 : Math.round((scale / fillScale(s, item)) * 1000) / 10;
    if (zoom !== 100) {
      out.zoomPercent = zoom;
    }
    if ((effectParam(item, "motion", "scale")?.keyframes ?? 0) > 0) {
      out.zoomAnimated = true;
    }
    if ((effectParam(item, "opacity", "opacity")?.keyframes ?? 0) > 0) {
      out.opacityAnimated = true;
    }
    const grade: Grade = {};
    for (const name of GRADE_PARAMS) {
      const v = floatValue(effectParam(item, "lumetri", name));
      if (v !== undefined && v !== GRADE_DEFAULTS[name]) {
        grade[name] = round3(v);
      }
    }
    if (Object.keys(grade).length > 0) {
      out.grade = grade;
    }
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

  async call<C extends keyof Commands>(
    command: C,
    params: Commands[C]["params"],
  ): Promise<Commands[C]["result"]> {
    return await this.api.execute(command, params);
  }

  async ask<R extends keyof Requests>(
    method: R,
    params: Requests[R]["params"],
  ): Promise<Requests[R]["result"]> {
    return await this.api.request(method, params);
  }

  async sequence(): Promise<RawSequence> {
    return await this.call("sequence.inspect", {});
  }

  async undoDepth(): Promise<number> {
    return (await this.call("history.list", {})).undo.length;
  }

  async waitForJob(id: number, onProgress: (fraction: number) => void = () => {}): Promise<Job> {
    for (;;) {
      const job = (await this.call("jobs.list", {})).find((j) => j.id === id);
      if (job === undefined) {
        throw new Error(`job ${id} disappeared`);
      }
      onProgress(job.progress);
      if (job.finished) {
        if (!job.status.toLowerCase().startsWith("done")) {
          throw new Error(job.status);
        }
        return job;
      }
      await sleep(40);
    }
  }

  async mediaDurationS(itemId: number, fps: number): Promise<number> {
    const { rows } = await this.call("project.items", { recursive: true });
    const parts = rows
      .find((r) => r.item === itemId)
      ?.cells["Media Duration"].split(/[:;]/)
      .map(Number);
    if (parts?.length !== 4 || parts.some(Number.isNaN)) {
      throw new Error(`cannot read the media duration of item ${itemId}`);
    }
    const [h = 0, m = 0, sec = 0, f = 0] = parts;
    return h * 3600 + m * 60 + sec + f / fps;
  }

  async closeGaps(clipId: number): Promise<void> {
    for (let pass = 0; pass < 100; pass++) {
      const s = await this.sequence();
      const { track } = locate(s, clipId);
      const items = track.items.filter((i) => !isTitle(i)).sort((a, b) => a.start - b.start);
      let cursor = 0;
      let gap: { from: number; to: number } | undefined;
      for (const i of items) {
        if (i.start > cursor) {
          gap = { from: cursor, to: i.start };
          break;
        }
        cursor = Math.max(cursor, i.end);
      }
      if (gap === undefined) {
        return;
      }
      await this.call("sequence.closeGap", { track: track.id, time: Math.round((gap.from + gap.to) / 2) });
    }
  }

  async state(): Promise<TimelineState> {
    const s = await this.sequence();
    const titleItems = s.video.flatMap((t) => t.items).filter(isTitle);
    const titles = await Promise.all(
      titleItems.map(async (i) => {
        const g = await this.call("graphics.list", { clip: i.clip });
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
