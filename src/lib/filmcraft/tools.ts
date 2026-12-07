import type { JsonObject, JsonSchema, ToolSpec } from "../contract";
import { GRADE_PARAMS } from "../contract";
import { checkArgs } from "./args";
import type { Engine } from "./engine";
import {
  audioOf,
  effectParam,
  fillScale,
  frameRate,
  isTitle,
  locate,
  toTicks,
  vecValue,
  videoClips,
} from "./engine";
import type { Point, RawItem, RawSequence } from "./types";
import { TICKS_PER_SECOND } from "./types";

const PRESETS = [
  "Teal Shadows, Warm Skin",
  "Night Exterior",
  "Golden Dusk",
  "Steel Blue",
  "Hard Sun",
  "Faded Print",
  "Silver Retention",
  "Cross Processed",
  "Warm Negative",
  "Neutral Mono",
  "Hard Mono",
  "Sepia Tone",
  "Cold Mono",
  "Lift Shadows",
  "Protect Highlights",
  "Half Saturation",
  "Boost Vibrance",
] as const;

const ASPECTS = {
  "16:9": { w: 16, h: 9 },
  "9:16": { w: 9, h: 16 },
  "1:1": { w: 1, h: 1 },
  "4:5": { w: 4, h: 5 },
};

const POSITIONS = ["top", "center", "bottom"] as const;

const MUTE_DB = -96;

interface ClipArg {
  clip: number;
}

export interface EditorArgs {
  get_timeline: Record<string, never>;
  split_at: { seconds: number };
  trim_clip: ClipArg & { source_in_s?: number; source_out_s?: number };
  delete_clip: ClipArg;
  move_clip: ClipArg & { to_index: number };
  set_speed: ClipArg & { speed: number };
  zoom: ClipArg & { zoom: number; end_zoom?: number; focus_x?: number; focus_y?: number };
  grade: { clip?: number; preset?: (typeof PRESETS)[number] } & Partial<
    Record<(typeof GRADE_PARAMS)[number], number>
  >;
  add_text: {
    text: string;
    start_s: number;
    end_s: number;
    position?: (typeof POSITIONS)[number];
    size?: number;
    color?: string;
  };
  fade: ClipArg & { type: "in" | "out" | "cross_dissolve"; seconds?: number };
  set_volume: ClipArg & { volume_percent?: number; mute?: boolean };
  set_aspect: { aspect: keyof typeof ASPECTS };
  undo: Record<string, never>;
}

export type EditorTool = keyof EditorArgs;

export type EditorCall = { [K in EditorTool]: { tool: K; args: EditorArgs[K] } }[EditorTool];

const clip: JsonSchema = {
  type: "number",
  description: "Clip id from get_timeline. Use the id in the video list; the clip's own audio follows it.",
};

export const toolSpecs: ToolSpec<EditorTool>[] = [
  {
    name: "get_timeline",
    description:
      "Read the current timeline. All times are in seconds. Lists video clips, audio clips, titles, per-clip effects (zoomPercent, gainDb, grade, animated flags) and transitions. Call it first and after edits to check the result.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "split_at",
    description:
      "Cut every clip that spans the given time into two clips (video and its audio together). Titles are not cut. Fails if no clip spans that time.",
    parameters: {
      type: "object",
      properties: {
        seconds: { type: "number", description: "Timeline time in seconds where the cut goes." },
      },
      required: ["seconds"],
      additionalProperties: false,
    },
  },
  {
    name: "trim_clip",
    description:
      "Change which part of the source media a clip plays. source_in_s and source_out_s are positions inside the original media file (the same scale as sourceInS in get_timeline). Give one or both. Later clips move to close or make room, so the timeline length changes. Cannot go before 0 or past the end of the media.",
    parameters: {
      type: "object",
      properties: {
        clip,
        source_in_s: { type: "number", description: "New start position in the source media, in seconds." },
        source_out_s: { type: "number", description: "New end position in the source media, in seconds." },
      },
      required: ["clip"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_clip",
    description:
      "Remove a clip with its audio and close the gap so later clips move earlier. Also removes a title by its id (no gap closing for titles).",
    parameters: { type: "object", properties: { clip }, required: ["clip"], additionalProperties: false },
  },
  {
    name: "move_clip",
    description:
      "Reorder the main video track: move a clip to a new position in the order of clips (0 is first). Other clips shift and no gap is left. Titles keep their times.",
    parameters: {
      type: "object",
      properties: {
        clip,
        to_index: { type: "integer", description: "New position in the clip order, starting at 0." },
      },
      required: ["clip", "to_index"],
      additionalProperties: false,
    },
  },
  {
    name: "set_speed",
    description:
      "Change playback speed of a clip and its audio. 2 plays twice as fast (the clip gets shorter), 0.5 plays at half speed (longer). Later clips move to close or make room.",
    parameters: {
      type: "object",
      properties: { clip, speed: { type: "number", description: "Speed multiplier, 1 is normal. Above 0." } },
      required: ["clip", "speed"],
      additionalProperties: false,
    },
  },
  {
    name: "zoom",
    description:
      "Scale a clip in the frame (a punch-in). zoom is a percent of the full frame: 100 is no zoom, 150 is a 1.5x punch-in. Give end_zoom to animate smoothly from zoom at the clip start to end_zoom at the clip end. focus_x and focus_y choose which point of the picture stays centred (0 is left or top, 1 is right or bottom, 0.5 is the middle). Calling it again replaces the earlier zoom.",
    parameters: {
      type: "object",
      properties: {
        clip,
        zoom: { type: "number", description: "Zoom percent at the start of the clip. 100 is no zoom." },
        end_zoom: {
          type: "number",
          description: "Optional zoom percent at the end of the clip, for a slow push-in.",
        },
        focus_x: { type: "number", description: "Horizontal focus from 0 to 1. Default 0.5." },
        focus_y: { type: "number", description: "Vertical focus from 0 to 1. Default 0.5." },
      },
      required: ["clip", "zoom"],
      additionalProperties: false,
    },
  },
  {
    name: "grade",
    description:
      "Colour grade clips. Give a named look (preset), or any of exposure, contrast, saturation, temperature, tint, or both (the look is applied first). Leave clip out to grade every video clip.",
    parameters: {
      type: "object",
      properties: {
        clip: { type: "number", description: "Clip id from get_timeline. Omit to grade all video clips." },
        preset: { type: "string", enum: [...PRESETS], description: "A named look." },
        exposure: { type: "number", description: "Brightness in stops, -5 to 5. 0 is unchanged." },
        contrast: { type: "number", description: "-100 to 100. 0 is unchanged." },
        saturation: { type: "number", description: "0 to 200. 100 is unchanged, 0 is black and white." },
        temperature: {
          type: "number",
          description: "-100 (cool, blue) to 100 (warm, orange). 0 is unchanged.",
        },
        tint: { type: "number", description: "-100 (green) to 100 (magenta). 0 is unchanged." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "add_text",
    description:
      "Add an on-screen title over the video between start_s and end_s. Keep the text short; use \\n for a second line. Set the aspect ratio first, because the title position depends on the frame size.",
    parameters: {
      type: "object",
      properties: {
        text: { type: "string", minLength: 1 },
        start_s: { type: "number", description: "Timeline time in seconds when the title appears." },
        end_s: { type: "number", description: "Timeline time in seconds when the title disappears." },
        position: {
          type: "string",
          enum: [...POSITIONS],
          description: "Where in the frame. Default bottom.",
        },
        size: { type: "number", description: "Text height as a percent of the frame height. Default 10." },
        color: { type: "string", description: "Hex colour like #ffffff (default) or #ffcc00." },
      },
      required: ["text", "start_s", "end_s"],
      additionalProperties: false,
    },
  },
  {
    name: "fade",
    description:
      "Fade a clip in from black, fade it out to black (picture and sound), or cross dissolve from this clip into the next clip on the track. For in and out the fade stays inside the clip. For cross_dissolve both clips need spare source media around the cut (a cut made with split_at has it).",
    parameters: {
      type: "object",
      properties: {
        clip,
        type: { type: "string", enum: ["in", "out", "cross_dissolve"] },
        seconds: { type: "number", description: "Length of the fade in seconds. Default 0.5." },
      },
      required: ["clip", "type"],
      additionalProperties: false,
    },
  },
  {
    name: "set_volume",
    description:
      "Set the loudness of a clip's audio, or mute it. volume_percent 100 is the original level, 50 is half as loud, 200 is twice. mute true silences the clip, mute false restores the level.",
    parameters: {
      type: "object",
      properties: {
        clip,
        volume_percent: { type: "number", description: "0 to 400. 100 is unchanged." },
        mute: { type: "boolean" },
      },
      required: ["clip"],
      additionalProperties: false,
    },
  },
  {
    name: "set_aspect",
    description:
      "Change the frame shape of the whole video: 16:9 (landscape), 9:16 (vertical), 1:1 (square) or 4:5. Clips are scaled to fill the new frame, so the sides or top and bottom are cropped. Do this before add_text and zoom.",
    parameters: {
      type: "object",
      properties: { aspect: { type: "string", enum: Object.keys(ASPECTS) } },
      required: ["aspect"],
      additionalProperties: false,
    },
  },
  {
    name: "undo",
    description: "Undo the last edit made by a tool (all of its steps) and return the timeline.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
];

const snap = (s: number, fps: number): number => Math.round(s * fps) / fps;

const secondsOf = (ticks: number): number => ticks / TICKS_PER_SECOND;

const videoItem = (s: RawSequence, id: number): RawItem => {
  const found = locate(s, id);
  if (found.kind !== "video") {
    throw new Error(`clip ${id} is a ${found.kind} clip; use the id of a video clip from the video list`);
  }
  return found.item;
};

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

const clearAnimation = async (e: Engine, item: RawItem, effect: string, param: string): Promise<void> => {
  if ((effectParam(item, effect, param)?.keyframes ?? 0) > 0) {
    await e.call("effects.toggleAnimation", { clip: item.clip, effect, param });
  }
};

const handlers: { [K in Exclude<EditorTool, "undo">]: (e: Engine, a: EditorArgs[K]) => Promise<void> } = {
  get_timeline: async () => {},

  split_at: async (e, a) => {
    const s = await e.sequence();
    const at = toTicks(snap(a.seconds, frameRate(s)));
    const spanning = [...s.video, ...s.audio]
      .flatMap((t) => t.items)
      .filter((i) => !isTitle(i) && i.start < at && at < i.end);
    if (spanning.length === 0) {
      throw new Error(
        `no clip spans ${secondsOf(at)}s (the timeline is ${secondsOf(s.duration)}s long, and a time on an existing cut has nothing to split)`,
      );
    }
    for (const i of spanning) {
      await e.call("timeline.razor", { time: at, clip: i.clip });
    }
  },

  trim_clip: async (e, a) => {
    const s = await e.sequence();
    const item = videoItem(s, a.clip);
    const fps = frameRate(s);
    const curIn = secondsOf(item.sourceIn);
    const curOut = secondsOf(item.sourceOut);
    const newIn = a.source_in_s ?? curIn;
    const newOut = a.source_out_s ?? curOut;
    const media = await e.mediaDurationS(item.item, fps);
    if (newIn < 0) {
      throw new Error("source_in_s cannot be below 0");
    }
    if (newOut > media + 0.5 / fps) {
      throw new Error(`source_out_s ${newOut} is past the end of the media (${media}s)`);
    }
    if (newOut - newIn < 1 / fps) {
      throw new Error("the clip must keep at least one frame: source_out_s must be after source_in_s");
    }
    const edges: { edge: "in" | "out"; frames: number }[] = [
      { edge: "in", frames: Math.round(((newIn - curIn) / item.speed) * fps) },
      { edge: "out", frames: Math.round(((newOut - curOut) / item.speed) * fps) },
    ];
    if (newIn >= curOut) {
      edges.reverse();
    }
    for (const { edge, frames } of edges) {
      if (frames !== 0) {
        await e.call("timeline.trim", {
          clip: item.clip,
          edge,
          mode: "ripple",
          deltaFrames: frames,
          linked: true,
        });
      }
    }
  },

  delete_clip: async (e, a) => {
    const found = locate(await e.sequence(), a.clip);
    await e.call("timeline.delete", { clips: [found.item.clip], ripple: found.kind !== "title" });
  },

  move_clip: async (e, a) => {
    const s = await e.sequence();
    const item = videoItem(s, a.clip);
    const { track } = locate(s, item.clip);
    const order = track.items.filter((i) => !isTitle(i)).sort((x, y) => x.start - y.start);
    const from = order.findIndex((i) => i.clip === item.clip);
    const to = a.to_index;
    const target = order[to];
    if (target === undefined) {
      throw new Error(`to_index must be from 0 to ${order.length - 1}`);
    }
    if (to === from) {
      throw new Error(`clip ${item.clip} is already at index ${to}`);
    }
    const time = secondsOf(to < from ? target.start : target.end);
    await e.call("timeline.move", {
      moves: [{ clip: item.clip, track: track.id, time: { seconds: time } }],
      insert: true,
    });
    await e.closeGaps(item.clip);
  },

  set_speed: async (e, a) => {
    const s = await e.sequence();
    const item = videoItem(s, a.clip);
    const { speed } = a;
    if (speed <= 0) {
      throw new Error('"speed" must be above 0');
    }
    await e.call("clip.speedDuration", {
      clips: [item.clip],
      speed: speed * 100,
      ripple: true,
      maintainPitch: true,
    });
  },

  zoom: async (e, a) => {
    const s = await e.sequence();
    const item = videoItem(s, a.clip);
    const start = a.zoom;
    const end = a.end_zoom;
    const fx = clamp(a.focus_x ?? 0.5, 0, 1);
    const fy = clamp(a.focus_y ?? 0.5, 0, 1);
    if (start <= 0 || (end !== undefined && end <= 0)) {
      throw new Error("zoom values must be above 0");
    }
    const anchor = vecValue(effectParam(item, "motion", "anchor"));
    if (anchor === undefined) {
      throw new Error(`clip ${item.clip} has no motion settings`);
    }
    const { width, height } = s.settings;
    const base = fillScale(s, item);
    const place = (percent: number): { scale: number; position: Point } => {
      const scale = (base * percent) / 100;
      const w = (anchor.x * 2 * scale) / 100;
      const h = (anchor.y * 2 * scale) / 100;
      const maxX = Math.max(0, (w - width) / 2);
      const maxY = Math.max(0, (h - height) / 2);
      return {
        scale,
        position: [
          width / 2 + clamp(-(fx - 0.5) * w, -maxX, maxX),
          height / 2 + clamp(-(fy - 0.5) * h, -maxY, maxY),
        ],
      };
    };
    await clearAnimation(e, item, "motion", "scale");
    await clearAnimation(e, item, "motion", "position");
    const set = async (p: ReturnType<typeof place>, time?: number): Promise<void> => {
      const extra = time === undefined ? {} : { keyframe: true, time };
      await e.call("effects.setParam", {
        clip: item.clip,
        effect: "motion",
        param: "scale",
        value: p.scale,
        ...extra,
      });
      await e.call("effects.setParam", {
        clip: item.clip,
        effect: "motion",
        param: "position",
        value: p.position,
        ...extra,
      });
    };
    if (end === undefined) {
      await set(place(start));
    } else {
      await set(place(start), item.start);
      await set(place(end), item.end);
    }
  },

  grade: async (e, a) => {
    const s = await e.sequence();
    const ids = a.clip === undefined ? videoClips(s).map((i) => i.clip) : [videoItem(s, a.clip).clip];
    const { preset } = a;
    const values = GRADE_PARAMS.flatMap((param) => {
      const value = a[param];
      return value === undefined ? [] : [{ param, value }];
    });
    if (preset === undefined && values.length === 0) {
      throw new Error("give a preset or at least one of exposure, contrast, saturation, temperature, tint");
    }
    if (preset !== undefined) {
      await e.call("lumetri.applyPreset", { name: preset, clips: ids });
    }
    const after = await e.sequence();
    for (const id of ids) {
      if (values.length === 0) {
        break;
      }
      if (!videoItem(after, id).effects.some((x) => x.effect === "lumetri")) {
        await e.call("effects.apply", { clips: [id], effect: "lumetri" });
      }
      for (const { param, value } of values) {
        await e.call("effects.setParam", { clip: id, effect: "lumetri", param, value });
      }
    }
  },

  add_text: async (e, a) => {
    const s = await e.sequence();
    const { text, start_s: start, end_s: end } = a;
    const duration = secondsOf(s.duration);
    if (start < 0 || end <= start || end > duration + 0.001) {
      throw new Error(
        `start_s and end_s must satisfy 0 <= start_s < end_s <= ${duration} (the timeline length)`,
      );
    }
    const color = a.color ?? "#ffffff";
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
      throw new Error('"color" must be a hex colour like #ffffff');
    }
    const position = a.position ?? "bottom";
    const { width, height } = s.settings;
    const size = Math.round((height * (a.size ?? 10)) / 100);
    const y = { top: height * 0.06 + size * 0.8, center: height / 2 + size * 0.3, bottom: height * 0.93 }[
      position
    ];
    const made = await e.call("graphics.newText", {
      text,
      position: [width / 2, Math.round(y)],
      size,
      seconds: end - start,
      time: toTicks(start),
    });
    await e.call("graphics.set", {
      clip: made.clip,
      props: { align: "center", fill_color: color, font_style: "Bold", shadow: true },
    });
    const { track } = locate(await e.sequence(), made.clip);
    await e.call("timeline.setTrack", { track: track.id, syncLock: false });
  },

  fade: async (e, a) => {
    const s = await e.sequence();
    const item = videoItem(s, a.clip);
    const kind = a.type;
    const length = a.seconds ?? 0.5;
    const clipLength = secondsOf(item.end - item.start);
    if (length <= 0 || length >= clipLength) {
      throw new Error(`"seconds" must be above 0 and below the clip length (${clipLength}s)`);
    }
    const audio = audioOf(s, item);
    if (kind === "cross_dissolve") {
      const next = locate(s, item.clip)
        .track.items.filter((i) => !isTitle(i) && i.start >= item.end)
        .sort((x, y) => x.start - y.start)[0];
      if (next === undefined) {
        throw new Error(`clip ${item.clip} has no clip after it on its track to dissolve into`);
      }
      const frames = Math.max(1, Math.round(length * frameRate(s)));
      await e.call("sequence.applyVideoTransition", {
        clip: item.clip,
        effect: "cross_dissolve",
        frames,
        edge: "out",
      });
      if (audio !== undefined) {
        await e.call("sequence.applyAudioTransition", {
          clip: audio.clip,
          effect: "constant_power",
          frames,
          edge: "out",
        });
      }
      return;
    }
    const span = toTicks(length);
    const keys =
      kind === "in"
        ? [
            { time: item.start, opacity: 0, level: MUTE_DB },
            { time: item.start + span, opacity: 100, level: 0 },
          ]
        : [
            { time: item.end - span, opacity: 100, level: 0 },
            { time: item.end, opacity: 0, level: MUTE_DB },
          ];
    for (const { time, opacity, level } of keys) {
      await e.call("effects.setParam", {
        clip: item.clip,
        effect: "opacity",
        param: "opacity",
        value: opacity,
        keyframe: true,
        time,
      });
      if (audio !== undefined) {
        await e.call("effects.setParam", {
          clip: audio.clip,
          effect: "volume",
          param: "level",
          value: level,
          keyframe: true,
          time,
        });
      }
    }
  },

  set_volume: async (e, a) => {
    const s = await e.sequence();
    const found = locate(s, a.clip);
    const audio =
      found.kind === "audio" ? found.item : found.kind === "video" ? audioOf(s, found.item) : undefined;
    if (audio === undefined) {
      throw new Error(`clip ${found.item.clip} has no audio`);
    }
    const { volume_percent: percent, mute } = a;
    if (percent === undefined && mute === undefined) {
      throw new Error("give volume_percent or mute");
    }
    if (percent !== undefined && (percent < 0 || percent > 400)) {
      throw new Error('"volume_percent" must be from 0 to 400');
    }
    const db =
      mute === true || percent === 0 ? MUTE_DB : percent === undefined ? 0 : 20 * Math.log10(percent / 100);
    await e.call("clip.audioGain", { clips: [audio.clip], mode: "set", db });
  },

  set_aspect: async (e, a) => {
    const s = await e.sequence();
    const { w, h } = ASPECTS[a.aspect];
    const long = Math.max(s.settings.width, s.settings.height);
    const unit = long / Math.max(w, h);
    const even = (n: number): number => Math.round(n / 2) * 2;
    await e.call("sequence.settings", { width: even(unit * w), height: even(unit * h) });
    const clips = videoClips(await e.sequence()).map((i) => i.clip);
    await e.call("clip.fillFrame", { clips });
  },
};

export const runCall = async <K extends Exclude<EditorTool, "undo">>(
  e: Engine,
  call: { tool: K; args: EditorArgs[K] },
): Promise<void> => await handlers[call.tool](e, call.args);

export function parseCall(
  name: string,
  args: JsonObject,
): { ok: true; call: EditorCall } | { ok: false; error: string } {
  const spec = toolSpecs.find((entry) => entry.name === name);
  if (spec === undefined) {
    return {
      ok: false,
      error: `unknown tool "${name}"; the tools are: ${toolSpecs.map((entry) => entry.name).join(", ")}`,
    };
  }
  const problem = checkArgs(spec.parameters, args);
  if (problem) {
    return { ok: false, error: problem };
  }
  return { ok: true, call: { tool: spec.name, args } as EditorCall };
}
