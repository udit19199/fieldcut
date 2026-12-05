"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Clip, GalleryItem, GenInput, GenModel } from "@/lib/contract";
import { imageDataUrl } from "@/lib/library";
import { MODELS, priceUsd } from "@/lib/models";
import { CAMERA_PRESETS, type CameraPreset, withPreset } from "@/lib/presets";
import { formatPrice } from "../format";
import { button, chip, field, label } from "../ui";
import { ChipGroup, Field } from "./chip-group";
import { Preview } from "./preview";
import { StartImage } from "./start-image";
import { isActive, useGeneration } from "./use-generation";

type Mode = "video" | "image";

const KEY_STORAGE = "fieldcut.falKey";

function choose<T>(options: T[], preferred: T, fallback: T): T {
  return options.includes(preferred) ? preferred : (options[0] ?? fallback);
}

export function Studio() {
  const from = useSearchParams().get("from");
  const [mode, setMode] = useState<Mode>("video");
  const [prompt, setPrompt] = useState("");
  const [modelId, setModelId] = useState("");
  const [durationPref, setDurationPref] = useState(5);
  const [aspectPref, setAspectPref] = useState("16:9");
  const [resolutionPref, setResolutionPref] = useState("720p");
  const [preset, setPreset] = useState<CameraPreset | null>(null);
  const [startImage, setStartImage] = useState<Clip | null>(null);
  const [falKey, setFalKey] = useState("");
  const generation = useGeneration();
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setFalKey(localStorage.getItem(KEY_STORAGE) ?? "");
  }, []);

  useEffect(() => {
    if (!from) return;
    fetch("/samples/gallery.json")
      .then((response) => response.json() as Promise<GalleryItem[]>)
      .then((items) => {
        const item = items.find((candidate) => candidate.id === from);
        if (!item) return;
        const match = MODELS.find(
          (candidate) => candidate.id === item.model || candidate.label === item.model,
        );
        setPrompt(item.prompt);
        setAspectPref(item.aspect);
        setDurationPref(item.durationS);
        if (match) {
          setModelId(match.id);
          setMode(match.kind === "text-to-image" ? "image" : "video");
        }
      });
  }, [from]);

  const available = MODELS.filter((candidate) => (mode === "image") === (candidate.kind === "text-to-image"));
  const model = available.find((candidate) => candidate.id === modelId) ?? available[0];
  if (!model) return <p className="p-8 text-sm text-muted">No models are available.</p>;

  const isImage = model.kind === "text-to-image";
  const duration = isImage ? 0 : choose(model.durations, durationPref, 0);
  const aspect = choose(model.aspects, aspectPref, "16:9");
  const resolution = choose(model.resolutions, resolutionPref, "");
  const input: GenInput = { prompt: prompt.trim(), durationS: duration, aspect, resolution };
  const cost = priceUsd(model, input);
  const busy = isActive(generation.job);
  const needsImage = model.kind === "image-to-video" && !startImage;
  const canGenerate = input.prompt.length > 0 && !busy && !needsImage;

  function switchMode(next: Mode) {
    setMode(next);
    setModelId("");
    setStartImage(null);
  }

  function choosePreset(next: CameraPreset) {
    const chosen = preset?.id === next.id ? null : next;
    setPrompt(withPreset(prompt, preset, chosen));
    setPreset(chosen);
  }

  function changeKey(value: string) {
    setFalKey(value);
    localStorage.setItem(KEY_STORAGE, value);
  }

  async function generate(chosen: GenModel) {
    previewRef.current?.scrollIntoView({ block: "nearest" });
    const imageUrl =
      chosen.kind === "image-to-video" && startImage ? await imageDataUrl(startImage.blob) : undefined;
    await generation.start({ modelId: chosen.id, input: imageUrl ? { ...input, imageUrl } : input }, falKey, {
      prompt: input.prompt,
      modelLabel: chosen.label,
    });
  }

  return (
    <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-6 md:px-8 md:py-10 lg:grid-cols-2 lg:gap-12">
      <form
        className="flex min-w-0 flex-col gap-8"
        onSubmit={(event) => {
          event.preventDefault();
          if (canGenerate) generate(model);
        }}
      >
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-[-0.03em]">Create</h1>
          <div className="flex rounded-full bg-surface p-1 shadow-[inset_0_0_0_1px_var(--color-line)]">
            {(["video", "image"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => switchMode(option)}
                className={`press h-8 rounded-full px-4 text-[13px] font-medium capitalize ${mode === option ? "bg-hover text-text" : "text-muted hover:text-text"}`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <label htmlFor="prompt" className={label}>
            Prompt
          </label>
          <textarea
            id="prompt"
            rows={4}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder={isImage ? "Describe the image" : "Describe the shot"}
            className={`${field} min-h-28 resize-y`}
          />
        </div>

        {!isImage && (
          <Field title="Camera move">
            <div className="flex flex-wrap gap-2">
              {CAMERA_PRESETS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={preset?.id === option.id}
                  className={chip(preset?.id === option.id)}
                  onClick={() => choosePreset(option)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </Field>
        )}

        <Field title="Model">
          <div className="grid gap-2 sm:grid-cols-2">
            {available.map((option) => {
              const selected = option.id === model.id;
              const rate = option.pricePerImage ?? option.pricePerSecond;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setModelId(option.id)}
                  className={`press flex flex-col gap-1 rounded-2xl px-4 py-3 text-left ${selected ? "bg-accent/15 shadow-[inset_0_0_0_1px_var(--color-accent)]" : "bg-surface shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-raised"}`}
                >
                  <span className="text-sm font-medium">{option.label}</span>
                  <span className="text-xs text-muted tabular-nums">
                    {option.kind === "image-to-video"
                      ? "Image to video"
                      : isImage
                        ? "Image"
                        : "Text to video"}
                    {rate !== undefined && ` · from ${formatPrice(rate)}${isImage ? "" : "/s"}`}
                  </span>
                </button>
              );
            })}
          </div>
        </Field>

        {model.kind === "image-to-video" && <StartImage image={startImage} onChange={setStartImage} />}

        {!isImage && (
          <ChipGroup<number>
            title="Duration"
            options={model.durations}
            value={duration}
            onChange={setDurationPref}
            format={(value) => `${value}s`}
          />
        )}
        <ChipGroup<string>
          title="Aspect"
          options={model.aspects}
          value={aspect}
          onChange={setAspectPref}
          glyph
        />
        <ChipGroup<string>
          title="Resolution"
          options={model.resolutions}
          value={resolution}
          onChange={setResolutionPref}
        />

        <div className="flex flex-col gap-2.5">
          <label htmlFor="fal-key" className={label}>
            Your fal.ai key
          </label>
          <input
            id="fal-key"
            type="password"
            autoComplete="off"
            value={falKey}
            onChange={(event) => changeKey(event.target.value)}
            placeholder="fal key"
            className={`${field} font-mono`}
          />
          <p className="text-xs text-muted">
            Saved in this browser only. Sent as the x-fal-key header to this app's /api/fal route, nowhere
            else.
          </p>
        </div>

        <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] z-10 -mx-4 flex items-center justify-between gap-4 border-t border-line bg-bg/90 px-4 py-3 backdrop-blur-xl md:bottom-0 md:-mx-8 md:px-8 lg:mx-0 lg:rounded-2xl lg:border lg:px-4">
          <p className="min-w-0 text-sm tabular-nums">
            <span className="text-muted">Estimated cost </span>
            <span className="font-medium">{formatPrice(cost)}</span>
            {!isImage && (
              <span className="hidden text-xs text-faint sm:inline">
                {" "}
                · {duration}s at {resolution}
              </span>
            )}
          </p>
          <button type="submit" disabled={!canGenerate} className={button("primary")}>
            {busy ? "Working…" : needsImage ? "Choose a start image" : "Generate"}
          </button>
        </div>
      </form>

      <div ref={previewRef} className="min-w-0 lg:sticky lg:top-10 lg:self-start">
        <Preview job={generation.job} aspect={aspect} onCancel={generation.cancel} />
      </div>
    </div>
  );
}
