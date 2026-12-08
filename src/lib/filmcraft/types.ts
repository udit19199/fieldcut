export const TICKS_PER_SECOND = 254_016_000_000;

export interface RawParam {
  keyframes: number;
  value: string;
}

interface RawEffect {
  effect: string;
  enabled: boolean;
  params: Record<string, RawParam>;
}

export interface RawItem {
  clip: number;
  item: number;
  name: string;
  enabled: boolean;
  start: number;
  end: number;
  startFrame: number;
  endFrame: number;
  sourceIn: number;
  sourceOut: number;
  speed: number;
  gainDb: number;
  link: number | null;
  effects: RawEffect[];
}

interface RawTransition {
  effect: string;
  from: number | null;
  to: number | null;
  start: number;
  duration: number;
}

export interface RawTrack {
  id: number;
  name: string;
  items: RawItem[];
  transitions: RawTransition[];
}

export interface RawSequence {
  duration: number;
  settings: { width: number; height: number; frame_rate: { num: number; den: number } };
  video: RawTrack[];
  audio: RawTrack[];
}

export interface Job {
  id: number;
  finished: boolean;
  progress: number;
  status: string;
  result?: { frames: number; path: string };
}

export type DockNode = { Tabs: { panels: string[] } } | { Split: { first: DockNode; second: DockNode } };

interface DockLayout {
  root: DockNode;
  floating: { panels: string[] }[];
}

export type Point = [x: number, y: number];

type None = Record<string, never>;

export type FrameExport =
  | { path: string; format: "png"; alpha: true; audio: false }
  | { path: string; format: "jpg"; quality: number; audio: false };

export type MediaExport = { range: "custom"; startSeconds: number; endSeconds: number } & (
  | { path: string; format: "aac" }
  | FrameExport
);

interface Transition {
  clip: number;
  effect: string;
  frames: number;
  edge: "out";
}

interface SetParam {
  clip: number;
  effect: string;
  param: string;
  value: number | Point;
  keyframe?: boolean;
  time?: number;
}

export interface Commands {
  "sequence.inspect": { params: None; result: RawSequence };
  "history.list": { params: None; result: { undo: string[]; redo: string[] } };
  "jobs.list": { params: None; result: Job[] };
  "project.items": {
    params: { recursive: true };
    result: { rows: { item: number; cells: { "Media Duration": string } }[] };
  };
  "file.newSequence": {
    params: { fromItem: number } | { name: string; width: number; height: number; fps: number };
    result: { sequence: number };
  };
  "file.saveCopy": { params: { path: string }; result: { path: string; bytes: number } };
  "file.exportFrame": {
    params: { path: string; format: "png"; time: number };
    result: { path: string; width: number; height: number };
  };
  "file.exportMedia": { params: MediaExport; result: { job: number; path: string; lastPath: string } };
  "edit.undo": { params: None; result: { undone: string } };
  "sequence.closeGap": { params: { track: number; time: number }; result: null };
  "sequence.settings": { params: { width: number; height: number }; result: { scaledClips: number } };
  "sequence.applyVideoTransition": { params: Transition; result: { transition: number } };
  "sequence.applyAudioTransition": { params: Transition; result: { transition: number } };
  "timeline.place": {
    params: {
      item: number;
      track: "V1" | "A1";
      seconds: number;
      duration?: { seconds: number };
      audio?: boolean;
    };
    result: { clips: number[] };
  };
  "timeline.razor": { params: { time: number; clip: number }; result: { cuts: number } };
  "timeline.trim": {
    params: { clip: number; edge: "in" | "out"; mode: "ripple"; deltaFrames: number; linked: true };
    result: { delta: number };
  };
  "timeline.delete": { params: { clips: number[]; ripple: boolean }; result: null };
  "timeline.move": {
    params: { moves: { clip: number; track: number; time: { seconds: number } }[]; insert: true };
    result: { moved: number[]; overwritten: number[] };
  };
  "timeline.setTrack": { params: { track: number; syncLock: boolean }; result: null };
  "clip.enable": { params: { clips: number[] }; result: null };
  "clip.speedDuration": {
    params: { clips: number[]; speed: number; ripple: true; maintainPitch: true };
    result: null;
  };
  "clip.audioGain": {
    params: { clips: number[]; mode: "set"; db: number };
    result: { clips: number; gainDb: { clip: number; gainDb: number }[] };
  };
  "clip.fillFrame": { params: { clips: number[] }; result: { clips: { clip: number; scale: number }[] } };
  "effects.apply": {
    params: { clips: number[]; effect: string };
    result: { applied: { clip: number; effect: string; index: number }[] };
  };
  "effects.setParam": {
    params: SetParam;
    result: { keyframes: number; param: string; value: number | Point };
  };
  "effects.toggleAnimation": { params: { clip: number; effect: string; param: string }; result: null };
  "effects.toggleEnabled": { params: { clip: number; index: number }; result: null };
  "lumetri.applyPreset": {
    params: { name: string; clips: number[] };
    result: { clips: number; preset: string };
  };
  "lumetri.exportCube": {
    params: { clip: number; path: string; size: number };
    result: { path: string; size: number; bytes: number; leftOut: string[] };
  };
  "graphics.newText": {
    params: { text: string; position: Point; size: number; seconds: number; time: number };
    result: { clip: number; layer: number };
  };
  "graphics.set": {
    params: {
      clip: number;
      props: { align: "center"; fill_color: string; font_style: "Bold"; shadow: true };
    };
    result: null;
  };
  "graphics.list": { params: { clip: number }; result: { clip: number; layers: { text?: string }[] } };
  "prefs.get": { params: { key: "appearance.uiScale" }; result: string };
  "prefs.set": {
    params: { key: "appearance.uiScale"; value: string };
    result: { appearance: { uiScale: string } };
  };
  "window.dockAction": { params: { action: { CloseGroup: { panel: string } } }; result: null };
}

export interface Requests {
  "ui.docking": { params: None; result: { focused: string; layout: DockLayout } };
  "ui.panel.close": { params: { panel: string }; result: null };
}

export interface FilmcraftApi {
  execute<C extends keyof Commands>(
    command: C,
    params: Commands[C]["params"],
  ): Promise<Commands[C]["result"]>;
  request<R extends keyof Requests>(method: R, params: Requests[R]["params"]): Promise<Requests[R]["result"]>;
  importFiles(files: File[]): Promise<{ items: number[]; errors: string[]; paths: string[] }>;
  openProject(
    file: File,
  ): Promise<{ path: string; schemaVersion: number; missingMedia: number; migrated: boolean }>;
  readFile(path: string): Promise<Uint8Array<ArrayBuffer>>;
}

export interface FrameLoad {
  wasmMs?: number;
  readyMs?: number;
  error?: string;
  fatal?: string;
}

declare global {
  interface Window {
    filmcraft?: FilmcraftApi;
    filmcraftLoad?: FrameLoad;
    File: typeof File;
    HTMLElement: typeof HTMLElement;
  }
}
