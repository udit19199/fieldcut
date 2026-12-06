import type { GenInput, GenModel } from "@/lib/contract";

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

const WAN_ASPECTS = ["16:9", "9:16", "1:1", "4:3", "3:4"];

const WAN_RATES = { "480p": 0.05, "720p": 0.1, "1080p": 0.2 };

const IMAGE_SIZES: Record<string, Size> = {
  "1:1": { width: 1024, height: 1024 },
  "16:9": { width: 1344, height: 768 },
  "9:16": { width: 768, height: 1344 },
  "4:3": { width: 1152, height: 896 },
  "3:4": { width: 896, height: 1152 },
};

export const MODELS: GenModel[] = [
  {
    id: "pixverse-v6-t2v",
    label: "PixVerse V6",
    kind: "text-to-video",
    endpoint: "fal-ai/pixverse/v6/text-to-video",
    durations: range(1, 15),
    aspects: ["16:9", "9:16", "1:1", "4:3", "3:4", "2:3", "3:2", "21:9"],
    resolutions: ["360p", "540p", "720p", "1080p"],
    pricePerSecond: 0.025,
  },
  {
    id: "wan-3-t2v",
    label: "Wan 3.0 text to video",
    kind: "text-to-video",
    endpoint: "alibaba/wan-3.0/text-to-video",
    durations: range(2, 15),
    aspects: WAN_ASPECTS,
    resolutions: ["480p", "720p", "1080p"],
    pricePerSecond: 0.05,
  },
  {
    id: "wan-3-i2v",
    label: "Wan 3.0 image to video",
    kind: "image-to-video",
    endpoint: "alibaba/wan-3.0/image-to-video",
    durations: range(2, 15),
    aspects: ["adaptive", ...WAN_ASPECTS],
    resolutions: ["480p", "720p", "1080p"],
    pricePerSecond: 0.05,
  },
  {
    id: "kling-v3-t2v",
    label: "Kling v3 text to video",
    kind: "text-to-video",
    endpoint: "fal-ai/kling-video/v3/standard/text-to-video",
    durations: range(3, 15),
    aspects: ["16:9", "9:16", "1:1"],
    resolutions: ["auto"],
    pricePerSecond: 0.084,
  },
  {
    id: "kling-v3-i2v",
    label: "Kling v3 image to video",
    kind: "image-to-video",
    endpoint: "fal-ai/kling-video/v3/standard/image-to-video",
    durations: range(3, 15),
    aspects: ["auto"],
    resolutions: ["auto"],
    pricePerSecond: 0.084,
  },
  {
    id: "flux-2-t2i",
    label: "FLUX 2",
    kind: "text-to-image",
    endpoint: "fal-ai/flux-2",
    durations: [],
    aspects: Object.keys(IMAGE_SIZES),
    resolutions: ["1MP"],
    pricePerImage: 0.012,
  },
];

export function modelOf(id: string): GenModel {
  const model = MODELS.find((entry) => entry.id === id);
  if (!model) throw new Error(`Unknown model ${id}`);
  return model;
}

const RATES: Record<string, Record<string, number>> = {
  "pixverse-v6-t2v": { "360p": 0.025, "540p": 0.035, "720p": 0.045, "1080p": 0.09 },
  "wan-3-t2v": WAN_RATES,
  "wan-3-i2v": WAN_RATES,
};

export function priceUsd(model: GenModel, input: GenInput): number {
  if (model.pricePerImage !== undefined) return model.pricePerImage;
  const rate = RATES[model.id]?.[input.resolution] ?? model.pricePerSecond ?? 0;
  return rate * input.durationS;
}

type Size = { width: number; height: number };

type FalInput =
  | {
      prompt: string;
      aspect_ratio: string;
      resolution: string;
      duration: number;
      generate_audio_switch: false;
    }
  | {
      prompt: string;
      aspect_ratio: string;
      resolution: string;
      duration: number;
      audio: false;
      start_image_url?: string;
    }
  | { prompt: string; aspect_ratio: string; duration: string; generate_audio: false }
  | { prompt: string; start_image_url?: string; duration: string; generate_audio: false }
  | { prompt: string; image_size?: Size };

export function falInput(model: GenModel, input: GenInput): FalInput {
  const { prompt, durationS, aspect, resolution, imageUrl } = input;
  switch (model.id) {
    case "pixverse-v6-t2v":
      return {
        prompt,
        aspect_ratio: aspect,
        resolution,
        duration: durationS,
        generate_audio_switch: false,
      };
    case "wan-3-t2v":
      return { prompt, aspect_ratio: aspect, resolution, duration: durationS, audio: false };
    case "wan-3-i2v":
      return {
        prompt,
        aspect_ratio: aspect,
        resolution,
        duration: durationS,
        audio: false,
        start_image_url: imageUrl,
      };
    case "kling-v3-t2v":
      return { prompt, aspect_ratio: aspect, duration: String(durationS), generate_audio: false };
    case "kling-v3-i2v":
      return { prompt, start_image_url: imageUrl, duration: String(durationS), generate_audio: false };
    default:
      return { prompt, image_size: IMAGE_SIZES[aspect] };
  }
}
