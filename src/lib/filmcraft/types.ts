export const TICKS_PER_SECOND = 254016000000;

export type FilmcraftApi = {
  execute(command: string, params?: Record<string, unknown>): Promise<unknown>;
  request(method: string, params?: Record<string, unknown>): Promise<unknown>;
  importFiles(files: File[]): Promise<{ items: number[]; errors: unknown[]; paths: string[] }>;
  openProject(file: File): Promise<unknown>;
  files(): Promise<{ path: string; size: number; kind: string }[]>;
  readFile(path: string): Promise<Uint8Array<ArrayBuffer>>;
};

export type FilmcraftWindow = Window & {
  filmcraft?: FilmcraftApi;
  filmcraftLoad?: { readyMs?: number };
};

export type RawParam = { keyframes: number; value: string };

export type RawEffect = { effect: string; enabled: boolean; params: Record<string, RawParam> };

export type RawItem = {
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
};

export type RawTransition = {
  effect: string;
  from: number | null;
  to: number | null;
  start: number;
  duration: number;
};

export type RawTrack = { id: number; name: string; items: RawItem[]; transitions: RawTransition[] };

export type RawSequence = {
  duration: number;
  settings: { width: number; height: number; frame_rate: { num: number; den: number } };
  video: RawTrack[];
  audio: RawTrack[];
};

export type Job = {
  id: number;
  finished: boolean;
  progress: number;
  status: string;
  result?: { frames?: number; path?: string };
};

export type Args = Record<string, unknown>;

export type DockNode = { Tabs: { panels: string[] } } | { Split: { first: DockNode; second: DockNode } };

export type DockLayout = { root: DockNode; floating: { panels: string[] }[] };
