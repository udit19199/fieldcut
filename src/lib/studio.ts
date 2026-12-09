import type { JsonObject } from "./contract";
import type { StudioCommand, StudioOutcome } from "./mcp-tools";

export type Shot = { picture: string; caption: string; seconds: number };

export type StoryPlan = { title: string; voiceover: string; hook: Shot & { motion: string }; shots: Shot[] };

export type Media = { base64: string; type: string };

export type StoryMedia = {
  title: string;
  voiceover: string;
  voice: Media;
  shots: { caption: string; seconds: number; media: Media }[];
  falCostUsd: number;
};

export type Replay = { tool: string; args: JsonObject };

export type Opening =
  | { kind: "story"; story: StoryMedia; render: boolean; replay: Replay[] }
  | { kind: "clip"; name: string; media: Media; replay: Replay[] };

export interface StudioHost {
  create(): string;
  idle(): boolean;
  run(command: StudioCommand): Promise<StudioOutcome>;
}

export const STORY_SIZE = { width: 720, height: 1280 };

declare global {
  interface Window {
    fieldcutStudio: StudioHost;
    fieldcutPrepare(): Promise<Opening>;
    fieldcutSave(base64: string): Promise<string>;
  }
}
