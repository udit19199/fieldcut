import type { GalleryItem, GenInput, GenModel } from "@/lib/contract";
import { MODELS } from "@/lib/models";
import { createStore } from "@/lib/store";

export interface Settings {
  prompt: string;
  modelId: string;
  durationS: number;
  aspect: string;
  resolution: string;
  presetId: string | null;
}

const STORE_KEY = "fieldcut.composer";

export const settings = createStore<Settings>({
  prompt: "",
  modelId: MODELS[0].id,
  durationS: 5,
  aspect: "16:9",
  resolution: "720p",
  presetId: null,
});

export function syncUrl() {
  const value = settings.get();
  const params = new URLSearchParams(window.location.search);
  params.set("model", value.modelId);
  params.set("duration", String(value.durationS));
  params.set("aspect", value.aspect);
  params.set("resolution", value.resolution);
  const search = `?${params}`;
  if (search !== window.location.search) {
    window.history.replaceState(null, "", search);
  }
}

settings.subscribe(() => {
  if (window.location.pathname === "/create") {
    syncUrl();
  }
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(settings.get()));
  } catch {
    return;
  }
});

function restoreSettings(params: URLSearchParams) {
  let saved: Partial<Settings> = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
  } catch {
    saved = {};
  }
  const fromUrl: Partial<Settings> = {};
  const model = params.get("model");
  const duration = Number(params.get("duration"));
  if (model && MODELS.some((entry) => entry.id === model)) {
    fromUrl.modelId = model;
  }
  if (duration) {
    fromUrl.durationS = duration;
  }
  if (params.get("aspect")) {
    fromUrl.aspect = params.get("aspect") ?? undefined;
  }
  if (params.get("resolution")) {
    fromUrl.resolution = params.get("resolution") ?? undefined;
  }
  settings.set((value) => normalize({ ...value, ...saved, ...fromUrl }));
}

export function recreate(item: GalleryItem) {
  const match = MODELS.find((candidate) => candidate.id === item.model || candidate.label === item.model);
  settings.set((value) =>
    normalize({
      ...value,
      prompt: item.prompt,
      aspect: item.aspect,
      durationS: item.durationS,
      presetId: null,
      modelId: match?.id ?? value.modelId,
    }),
  );
}

function choose<T>(options: T[], preferred: T, fallback: T): T {
  return options.includes(preferred) ? preferred : (options[0] ?? fallback);
}

function normalize(value: Settings): Settings {
  const model = MODELS.find((entry) => entry.id === value.modelId) ?? MODELS[0];
  const pick = <T>(options: T[], preferred: T, initial: T): T =>
    options.includes(preferred) ? preferred : choose(options, initial, preferred);
  const { durationS, aspect, resolution } = settings.initial;
  return {
    ...value,
    modelId: model.id,
    durationS: pick(model.durations, value.durationS, durationS),
    aspect: pick(model.aspects, value.aspect, aspect),
    resolution: pick(model.resolutions, value.resolution, resolution),
  };
}

if (typeof window !== "undefined") {
  restoreSettings(new URLSearchParams(window.location.search));
}

export function resolve(value: Settings): { model: GenModel; input: GenInput } {
  const model = MODELS.find((entry) => entry.id === value.modelId) ?? MODELS[0];
  const image = model.kind === "text-to-image";
  return {
    model,
    input: {
      prompt: value.prompt.trim(),
      durationS: image ? 0 : choose(model.durations, value.durationS, 0),
      aspect: choose(model.aspects, value.aspect, "16:9"),
      resolution: choose(model.resolutions, value.resolution, ""),
    },
  };
}
