import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { Media, Opening, Replay, StoryMedia } from "@/lib/studio";

import { hooksGate, llmGate } from "./gates";
import { HttpError, parseJson } from "./http";
import { addMedia, getMedia, mediaBytes } from "./media";
import type { Source } from "./projects";
import { getProject, recordEvent, replaySteps, saveSource } from "./projects";
import type { Bridge } from "./studio";
import { saveExport, studio } from "./studio";

const dataDir = () => process.env.DATA_DIR?.trim() || join(process.cwd(), "data");
const framePath = (project: string) => join(dataDir(), "frames", `${project}.jpg`);

export async function saveFrame(project: string, base64: string): Promise<void> {
  await mkdir(join(dataDir(), "frames"), { recursive: true });
  await writeFile(framePath(project), Buffer.from(base64, "base64"));
}

export const hasFrame = (project: string): boolean => existsSync(framePath(project));

export const readFrame = async (project: string): Promise<Buffer | null> =>
  await readFile(framePath(project)).catch(() => null);

async function gate(userId: string, path: string, body: string): Promise<{ status: number; body: string }> {
  const input = parseJson<unknown>(body);
  return await (path.endsWith("/hooks")
    ? hooksGate(userId, `studio:${userId}`, input)
    : llmGate(userId, `studio:${userId}`, input)
  ).then(
    (result) => ({ status: 200, body: JSON.stringify(result) }),
    (error: Error) => ({
      status: error instanceof HttpError ? error.status : 502,
      body: JSON.stringify({ error: error instanceof HttpError ? error.message : "The request failed." }),
    }),
  );
}

export const bridge = (
  userId: string,
  origin: string,
  project: string,
  prepare: () => Promise<Opening>,
): Bridge => ({
  prepare,
  save: async (video) => {
    const video_url = `${origin}/api/studio/${await saveExport(video)}`;
    recordEvent(project, {
      actor: "Fieldcut",
      tool: "export",
      args: { video_url },
      summary: "MP4 ready",
      revision: null,
    });
    return video_url;
  },
  api: async (path, body) => await gate(userId, path, body),
});

const asMedia = async (userId: string, id: string): Promise<Media> => {
  const { row, bytes } = await mediaBytes(userId, id);
  return { base64: bytes.toString("base64"), type: row.type };
};

export async function keepStory(userId: string, project: string, story: StoryMedia): Promise<void> {
  const save = async ({ base64, type }: Media) =>
    (
      await addMedia(userId, Buffer.from(base64, "base64"), type, {
        origin: "story",
        prompt: story.title,
        job: project,
      })
    ).id;
  saveSource(project, {
    kind: "story",
    title: story.title,
    voiceover: story.voiceover,
    voice: await save(story.voice),
    shots: await Promise.all(
      story.shots.map(async ({ caption, seconds, media }) => ({
        caption,
        seconds,
        media: await save(media),
      })),
    ),
    fal_cost_usd: story.falCostUsd,
  });
}

async function openingOf(userId: string, name: string, source: Source, replay: Replay[]): Promise<Opening> {
  switch (source.kind) {
    case "story": {
      return {
        kind: "story",
        render: false,
        replay,
        story: {
          title: source.title,
          voiceover: source.voiceover,
          voice: await asMedia(userId, source.voice),
          shots: await Promise.all(
            source.shots.map(async ({ caption, seconds, media }) => ({
              caption,
              seconds,
              media: await asMedia(userId, media),
            })),
          ),
          falCostUsd: source.fal_cost_usd,
        },
      };
    }
    case "clip": {
      return { kind: "clip", name, media: await asMedia(userId, source.media), replay };
    }
    case "sample": {
      const bytes = await readFile(join(process.cwd(), "public", "samples", `${source.sample}.mp4`));
      return { kind: "clip", name, media: { base64: bytes.toString("base64"), type: "video/mp4" }, replay };
    }
    default: {
      throw new HttpError(
        409,
        "This project's video never finished, so it cannot be reopened. Make a new one.",
      );
    }
  }
}

export function checkClip(userId: string, media: string): void {
  if (getMedia(userId, media).kind !== "video") {
    throw new HttpError(400, "A project starts from a video. Pick a video media id from list_media.");
  }
}

export async function openProject(userId: string, origin: string, project: string): Promise<string> {
  const { name, source } = getProject(userId, project);
  const replay = replaySteps(project);
  return await studio.create(
    project,
    bridge(userId, origin, project, async () => await openingOf(userId, name, source, replay)),
  );
}
