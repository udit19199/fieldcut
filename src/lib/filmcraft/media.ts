import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSource,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
} from "mediabunny";
import { type Engine, errorText, frameRate, sleep, toTicks } from "./engine";
import { type Job, TICKS_PER_SECOND } from "./types";

const FRAME_PATH = "/frames/frame.png";
const JPEG_DIR = "/exports/v";
const JPEG_PATH = `${JPEG_DIR}/s.jpg`;
const AUDIO_PATH = "/exports/a.m4a";

const canvas2d = (
  width: number,
  height: number,
): { canvas: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D } => {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("cannot create a 2d canvas");
  return { canvas, ctx };
};

export const frame = async (e: Engine, seconds: number): Promise<Blob> => {
  const s = await e.sequence();
  const last = s.duration / TICKS_PER_SECOND - 1 / frameRate(s);
  const time = toTicks(Math.min(Math.max(seconds, 0), last));
  for (let attempt = 0; ; attempt++) {
    try {
      await e.call("file.exportFrame", { path: FRAME_PATH, format: "png", time });
      break;
    } catch (err) {
      if (attempt >= 60 || !errorText(err).includes("still loading")) throw err;
      await sleep(100);
    }
  }
  const bitmap = await createImageBitmap(new Blob([await e.api.readFile(FRAME_PATH)]));
  const { canvas, ctx } = canvas2d(bitmap.width, bitmap.height);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas.convertToBlob({ type: "image/png" });
};

const exportMedia = async (
  e: Engine,
  params: Record<string, unknown>,
  onProgress?: (fraction: number) => void,
): Promise<Job> => {
  const { job } = await e.call<{ job: number }>("file.exportMedia", params);
  return e.waitForJob(job, onProgress);
};

export type Source = {
  jpegs: Uint8Array<ArrayBuffer>[];
  audio: Uint8Array<ArrayBuffer> | undefined;
  fps: number;
};

export const renderSource = async (
  e: Engine,
  range: { startS: number; endS: number } | null,
  onProgress: (fraction: number) => void,
): Promise<Source> => {
  const s = await e.sequence();
  const duration = s.duration / TICKS_PER_SECOND;
  const { startS, endS } = range ?? { startS: 0, endS: duration };
  if (startS < 0 || endS <= startS || endS > duration + 0.001) {
    throw new Error(`the export range must satisfy 0 <= startS < endS <= ${duration}`);
  }
  const span = { range: "custom", startSeconds: startS, endSeconds: Math.min(endS, duration) };
  const images = await exportMedia(
    e,
    { format: "jpg", quality: 90, audio: false, path: JPEG_PATH, ...span },
    (f) => onProgress(f * 0.35),
  );
  const hasAudio = s.audio.some((t) => t.items.length > 0);
  if (hasAudio) await exportMedia(e, { format: "aac", path: AUDIO_PATH, ...span });
  const numbered = (await e.api.files())
    .map((f) => ({ path: f.path, n: Number(new RegExp(`^${JPEG_DIR}/s(\\d+)\\.jpg$`).exec(f.path)?.[1]) }))
    .filter((f) => !Number.isNaN(f.n))
    .sort((x, y) => x.n - y.n)
    .slice(0, images.result?.frames);
  const jpegs = await Promise.all(numbered.map((f) => e.api.readFile(f.path)));
  const audio = hasAudio ? await e.api.readFile(AUDIO_PATH) : undefined;
  onProgress(0.4);
  return { jpegs, audio, fps: frameRate(s) };
};

export const encodeMp4 = async (
  { jpegs, audio, fps }: Source,
  onProgress: (fraction: number) => void,
): Promise<Blob> => {
  const firstJpeg = jpegs[0];
  if (firstJpeg === undefined) throw new Error("FilmCraft exported no frames");
  const first = await createImageBitmap(new Blob([firstJpeg]));
  const width = first.width - (first.width % 2);
  const height = first.height - (first.height % 2);
  first.close();
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const { canvas, ctx } = canvas2d(width, height);
  const video = new CanvasSource(canvas, { codec: "avc", bitrate: QUALITY_HIGH });
  output.addVideoTrack(video, { frameRate: fps });
  const input =
    audio === undefined
      ? null
      : new Input({ source: new BlobSource(new Blob([audio])), formats: ALL_FORMATS });
  const track = input === null ? null : await input.getPrimaryAudioTrack();
  const audioSource = track === null ? null : new EncodedAudioPacketSource("aac");
  if (audioSource !== null) output.addAudioTrack(audioSource);
  await output.start();
  for (const [i, jpeg] of jpegs.entries()) {
    const bitmap = await createImageBitmap(new Blob([jpeg]));
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    await video.add(i / fps, 1 / fps);
    onProgress(0.4 + (0.6 * (i + 1)) / jpegs.length);
  }
  if (track !== null && audioSource !== null) {
    const decoderConfig = await track.getDecoderConfig();
    let first = true;
    for await (const packet of new EncodedPacketSink(track).packets()) {
      await audioSource.add(packet, first ? { decoderConfig: decoderConfig ?? undefined } : undefined);
      first = false;
    }
  }
  await output.finalize();
  onProgress(1);
  if (target.buffer === null) throw new Error("the encoder produced no data");
  return new Blob([target.buffer], { type: "video/mp4" });
};
