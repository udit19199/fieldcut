import type { Engine } from "./engine";
import { effectParam, floatValue, frameRate, isTitle, sleep, toTicks, videoClips } from "./engine";
import type { Lut, LutFilter } from "./lut";
import { createLutFilter, parseCube } from "./lut";
import type { FrameExport, Job, MediaExport, RawItem, RawSequence } from "./types";
import { TICKS_PER_SECOND } from "./types";

const FRAME_PATH = "/frames/frame.png";
const JPEG_PATH = "/exports/v/s.jpg";
const AUDIO_PATH = "/exports/a.m4a";
const CUBE_PATH = "/exports/grade.cube";
const overlayPath = (n: number): string => `/exports/o${n}/o.png`;
const CUBE_SIZE = 33;
const FIRST_BATCH = 30;
const MIN_BATCH = 4;
const MAX_BATCH = 60;
const BATCH_MS = 800;
const DECODE_AHEAD = 6;
const ENCODE_QUEUE_BYTES = 256 * 1024 * 1024;
const PREPARE_SHARE = 0.1;
const RENDER_SHARE = 0.8;

const canvas2d = (
  width: number,
  height: number,
): { canvas: OffscreenCanvas; ctx: OffscreenCanvasRenderingContext2D } => {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("cannot create a 2d canvas");
  }
  return { canvas, ctx };
};

export const frame = async (e: Engine, seconds: number): Promise<Blob> => {
  const s = await e.sequence();
  const last = s.duration / TICKS_PER_SECOND - 1 / frameRate(s);
  const time = toTicks(Math.min(Math.max(seconds, 0), last));
  for (let attempt = 0; ; attempt++) {
    const loading = await e.call("file.exportFrame", { path: FRAME_PATH, format: "png", time }).then(
      () => false,
      (error: Error) => {
        if (attempt >= 60 || !error.message.includes("still loading")) {
          throw error;
        }
        return true;
      },
    );
    if (!loading) {
      break;
    }
    await sleep(100);
  }
  const bitmap = await createImageBitmap(new Blob([await e.api.readFile(FRAME_PATH)]));
  const { canvas, ctx } = canvas2d(bitmap.width, bitmap.height);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return await canvas.convertToBlob({ type: "image/png" });
};

const exportMedia = async (e: Engine, params: MediaExport): Promise<Job> => {
  const { job } = await e.call("file.exportMedia", params);
  return await e.waitForJob(job);
};

type Edit = () => Promise<null>;

const withEdits = async <T>(e: Engine, edits: Edit[], task: () => Promise<T>): Promise<T> => {
  const depth = await e.undoDepth();
  const apply = async (): Promise<T> => {
    for (const edit of edits) {
      await edit();
    }
    return await task();
  };
  return await apply().finally(async () => {
    for (let n = await e.undoDepth(); n > depth; n--) {
      await e.call("edit.undo", {});
    }
  });
};

const numberedPaths = (job: Job, count: number): string[] => {
  const match = /^(.*?)(\d+)(\.[a-z]+)$/.exec(job.result?.path ?? "");
  if (match === null) {
    throw new Error("FilmCraft did not name its frames");
  }
  const [, stem = "", digits = "", ext = ""] = match;
  return Array.from({ length: count }, (_, i) => `${stem}${String(i).padStart(digits.length, "0")}${ext}`);
};

const exportFrames = async (
  e: Engine,
  params: FrameExport,
  fps: number,
  from: number,
  to: number,
  onBatch: (first: number, paths: string[]) => Promise<void>,
): Promise<void> => {
  let size = FIRST_BATCH;
  for (let a = from; a < to; ) {
    const b = Math.min(a + size, to);
    const t0 = performance.now();
    const job = await exportMedia(e, {
      ...params,
      range: "custom",
      startSeconds: a / fps,
      endSeconds: b / fps,
    });
    const took = performance.now() - t0;
    if (job.result?.frames !== b - a) {
      throw new Error(`FilmCraft rendered ${job.result?.frames} frames instead of ${b - a}`);
    }
    size = Math.min(MAX_BATCH, Math.max(MIN_BATCH, Math.round((size * BATCH_MS) / took)));
    await onBatch(a - from, numberedPaths(job, b - a));
    a = b;
  }
};

const decode = async (e: Engine, path: string): Promise<ImageBitmap> =>
  await createImageBitmap(new Blob([await e.api.readFile(path)]));

const decodeAll = async function* decodeAll(e: Engine, paths: string[]): AsyncGenerator<ImageBitmap> {
  const pending: Promise<ImageBitmap>[] = [];
  const todo = paths.values();
  const fill = (): void => {
    while (pending.length < DECODE_AHEAD) {
      const next = todo.next();
      if (next.done) {
        return;
      }
      pending.push(decode(e, next.value));
    }
  };
  fill();
  for (let head = pending.shift(); head !== undefined; head = pending.shift()) {
    fill();
    yield await head;
  }
};

interface Span {
  from: number;
  to: number;
  lut: Lut;
}

interface Grade {
  spans: Span[];
  filter: LutFilter;
  graded: RawItem[];
  titles: RawItem[];
  others: RawItem[];
}

const lumetriAt = (item: RawItem): number =>
  item.effects.findIndex((x) => x.effect === "lumetri" && x.enabled);

const fullOpacity = (item: RawItem): boolean => {
  const opacity = effectParam(item, "opacity", "opacity");
  return opacity === undefined || (opacity.keyframes === 0 && (floatValue(opacity) ?? 100) === 100);
};

const planGrade = async (
  e: Engine,
  s: RawSequence,
  from: number,
  to: number,
  size: { width: number; height: number },
): Promise<Grade | null> => {
  const graded = videoClips(s).filter(
    (i) => i.enabled && lumetriAt(i) >= 0 && i.endFrame > from && i.startFrame < to,
  );
  const mediaTracks = s.video.filter((t) => t.items.some((i) => !isTitle(i)));
  if (
    graded.length === 0 ||
    mediaTracks.length > 1 ||
    s.video.some((t) => t.transitions.length > 0) ||
    !graded.every(fullOpacity)
  ) {
    return null;
  }
  const filter = createLutFilter(size.width, size.height);
  if (filter === null) {
    return null;
  }
  const spans: Span[] = [];
  for (const item of graded) {
    const cube = await e
      .call("lumetri.exportCube", {
        clip: item.clip,
        path: CUBE_PATH,
        size: CUBE_SIZE,
      })
      .catch(() => null);
    if (cube === null || cube.leftOut.length > 0) {
      return null;
    }
    const lut = parseCube(new TextDecoder().decode(await e.api.readFile(CUBE_PATH)));
    spans.push({ from: item.startFrame - from, to: item.endFrame - from, lut });
  }
  const covered = (i: RawItem): boolean =>
    spans.some((x) => i.startFrame - from < x.to && i.endFrame - from > x.from);
  const titles = s.video.flatMap((t) => t.items).filter((i) => isTitle(i) && i.enabled);
  return {
    spans,
    filter,
    graded,
    titles: titles.filter(covered),
    others: titles.filter((i) => !covered(i)),
  };
};

interface Overlay {
  from: number;
  paths: string[];
}

export const exportMp4 = async (
  e: Engine,
  range: { startS: number; endS: number } | null,
  onProgress: (fraction: number) => void,
): Promise<Blob> => {
  const {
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
  } = await import("mediabunny");
  const s = await e.sequence();
  const fps = frameRate(s);
  const duration = s.duration / TICKS_PER_SECOND;
  const { startS, endS } = range ?? { startS: 0, endS: duration };
  if (startS < 0 || endS <= startS || endS > duration + 0.001) {
    throw new Error(`the export range must satisfy 0 <= startS < endS <= ${duration}`);
  }
  const from = Math.round(startS * fps);
  const to = Math.max(from + 1, Math.round(Math.min(endS, duration) * fps));
  const total = to - from;
  const size = {
    width: s.settings.width - (s.settings.width % 2),
    height: s.settings.height - (s.settings.height % 2),
  };
  let reported = 0;
  const report = (fraction: number): void => {
    reported = Math.max(reported, Math.min(fraction, 1));
    onProgress(reported);
  };

  const grade = await planGrade(e, s, from, to, size);
  report(0.01);
  const hasAudio = s.audio.some((t) => t.items.length > 0);
  if (hasAudio) {
    await exportMedia(e, {
      format: "aac",
      path: AUDIO_PATH,
      range: "custom",
      startSeconds: startS,
      endSeconds: Math.min(endS, duration),
    });
  }
  report(0.02);

  const overlays: Overlay[] = [];
  if (grade !== null) {
    const media = videoClips(s).filter((i) => i.enabled);
    for (const [n, title] of grade.titles.entries()) {
      const hide = [...media, ...grade.others, ...grade.titles.filter((t) => t !== title)];
      const first = Math.max(title.startFrame, from);
      const overlay: Overlay = { from: first - from, paths: [] };
      await withEdits(
        e,
        [async () => await e.call("clip.enable", { clips: hide.map((i) => i.clip) })],
        async () =>
          await exportFrames(
            e,
            { format: "png", alpha: true, audio: false, path: overlayPath(n) },
            fps,
            first,
            Math.min(title.endFrame, to),
            async (_, paths) => {
              overlay.paths.push(...paths);
            },
          ),
      );
      overlays.push(overlay);
      report(0.02 + (PREPARE_SHARE - 0.02) * ((n + 1) / grade.titles.length));
    }
  }

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const { canvas, ctx } = canvas2d(size.width, size.height);
  const video = new CanvasSource(canvas, { codec: "avc", bitrate: QUALITY_HIGH });
  output.addVideoTrack(video, { frameRate: fps });
  const input = hasAudio
    ? new Input({
        source: new BlobSource(new Blob([await e.api.readFile(AUDIO_PATH)])),
        formats: ALL_FORMATS,
      })
    : null;
  const track = input === null ? null : await input.getPrimaryAudioTrack();
  const audioSource = track === null ? null : new EncodedAudioPacketSource("aac");
  if (audioSource !== null) {
    output.addAudioTrack(audioSource);
  }
  await output.start();

  const edits: Edit[] = [];
  if (grade !== null) {
    for (const item of grade.graded) {
      edits.push(
        async () => await e.call("effects.toggleEnabled", { clip: item.clip, index: lumetriAt(item) }),
      );
    }
    if (grade.titles.length > 0) {
      edits.push(async () => await e.call("clip.enable", { clips: grade.titles.map((i) => i.clip) }));
    }
  }
  const encodeAhead = Math.min(
    MAX_BATCH,
    Math.max(MIN_BATCH, Math.floor(ENCODE_QUEUE_BYTES / (size.width * size.height * 4))),
  );
  const inflight: Promise<void>[] = [];
  let encoded = 0;
  const share = (rendered: number): number =>
    PREPARE_SHARE +
    (0.95 - PREPARE_SHARE) * ((RENDER_SHARE * rendered + (1 - RENDER_SHARE) * encoded) / total);
  await withEdits(
    e,
    edits,
    async () =>
      await exportFrames(
        e,
        { format: "jpg", quality: 90, audio: false, path: JPEG_PATH },
        fps,
        from,
        to,
        async (first, paths) => {
          report(share(first + paths.length));
          let index = first;
          for await (const bitmap of decodeAll(e, paths)) {
            const span = grade?.spans.find((x) => index >= x.from && index < x.to);
            ctx.drawImage(
              grade !== null && span !== undefined ? grade.filter.apply(bitmap, span.lut) : bitmap,
              0,
              0,
              size.width,
              size.height,
            );
            bitmap.close();
            for (const overlay of overlays) {
              const path = overlay.paths[index - overlay.from];
              if (path === undefined) {
                continue;
              }
              const layer = await decode(e, path);
              ctx.drawImage(layer, 0, 0, size.width, size.height);
              layer.close();
            }
            inflight.push(video.add(index / fps, 1 / fps));
            if (inflight.length > encodeAhead) {
              await inflight.shift();
            }
            index++;
            encoded++;
            report(share(first + paths.length));
          }
        },
      ),
  );

  await Promise.all(inflight);
  if (track !== null && audioSource !== null) {
    const decoderConfig = await track.getDecoderConfig();
    let firstPacket = true;
    for await (const packet of new EncodedPacketSink(track).packets()) {
      await audioSource.add(packet, firstPacket ? { decoderConfig: decoderConfig ?? undefined } : undefined);
      firstPacket = false;
    }
  }
  report(0.97);
  await output.finalize();
  report(1);
  if (target.buffer === null) {
    throw new Error("the encoder produced no data");
  }
  return new Blob([target.buffer], { type: "video/mp4" });
};
