import { del, entries, get, set } from "idb-keyval";

import type { Clip, ClipSource } from "./contract";

const PREFIX = "clip:";
const POSTER_EDGE = 480;
const START_IMAGE_EDGE = 1280;

export async function listClips(): Promise<Clip[]> {
  const all = await entries<IDBValidKey, Clip>();
  return all
    .filter(([key]) => String(key).startsWith(PREFIX))
    .map(([, clip]) => clip)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function getClip(id: string): Promise<Clip | undefined> {
  return await get<Clip>(PREFIX + id);
}

export async function saveClip(clip: Clip): Promise<void> {
  return await set(PREFIX + clip.id, clip);
}

export async function removeClip(id: string): Promise<void> {
  return await del(PREFIX + id);
}

function scaled(source: CanvasImageSource, width: number, height: number, edge: number): string {
  const ratio = Math.min(1, edge / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("This browser cannot draw images.");
  }
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

async function loadVideo(url: string): Promise<HTMLVideoElement> {
  return await new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadeddata = () => {
      resolve(video);
    };
    video.onerror = () => {
      reject(new Error("This file could not be read as a video."));
    };
    video.src = url;
  });
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  return await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      resolve(image);
    };
    image.onerror = () => {
      reject(new Error("This file could not be read as an image."));
    };
    image.src = url;
  });
}

async function seek(video: HTMLVideoElement, seconds: number): Promise<void> {
  return await new Promise((resolve) => {
    video.onseeked = () => {
      resolve();
    };
    video.currentTime = seconds;
  });
}

async function readClip(file: File, source: ClipSource, url: string): Promise<Clip> {
  const base = { id: crypto.randomUUID(), name: file.name, blob: file, source, createdAt: Date.now() };
  if (file.type.startsWith("image/")) {
    const image = await loadImage(url);
    const posterUrl = scaled(image, image.naturalWidth, image.naturalHeight, POSTER_EDGE);
    return { ...base, durationS: 0, width: image.naturalWidth, height: image.naturalHeight, posterUrl };
  }
  const video = await loadVideo(url);
  await seek(video, Math.min(0.5, video.duration / 2));
  const posterUrl = scaled(video, video.videoWidth, video.videoHeight, POSTER_EDGE);
  return {
    ...base,
    durationS: video.duration,
    width: video.videoWidth,
    height: video.videoHeight,
    posterUrl,
  };
}

export async function clipFromFile(file: File, source: ClipSource): Promise<Clip> {
  const url = URL.createObjectURL(file);
  return await readClip(file, source, url).finally(() => {
    URL.revokeObjectURL(url);
  });
}

export async function imageDataUrl(blob: Blob): Promise<string> {
  const url = URL.createObjectURL(blob);
  return await loadImage(url)
    .then((image) => scaled(image, image.naturalWidth, image.naturalHeight, START_IMAGE_EDGE))
    .finally(() => {
      URL.revokeObjectURL(url);
    });
}
