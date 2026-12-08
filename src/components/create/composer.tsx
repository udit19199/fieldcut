"use client";

import type { ComponentProps } from "react";
import { useRef, useState, useSyncExternalStore } from "react";

import { island } from "@/components/ui/island";
import { KeyField } from "@/components/ui/key-field";
import type { Clip } from "@/lib/contract";
import { imageDataUrl } from "@/lib/library";
import { MODELS } from "@/lib/models";
import { CAMERA_PRESETS, withPreset } from "@/lib/presets";
import { createStore, useStore } from "@/lib/store";

import { button, chip } from "../ui";
import type { Option } from "./chip-group";
import { ChipMenu, ChipPopover } from "./chip-group";
import type { Settings } from "./settings";
import { resolve, settings } from "./settings";
import type { StartImage as StartImageView } from "./start-image";
import { FAL_KEY, jobs, startJob } from "./use-generation";

const StartImage = island<ComponentProps<typeof StartImageView>>(
  async () => await import("./start-image").then((module) => ({ default: module.StartImage })),
  () => (
    <button type="button" className={chip(false)}>
      Start image
    </button>
  ),
);

const KIND_GROUP = {
  "text-to-video": "Text to video",
  "image-to-video": "Image to video",
  "text-to-image": "Image",
};

const KIND_ORDER = Object.keys(KIND_GROUP);

const MODEL_OPTIONS: Option<string>[] = [...MODELS]
  .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
  .map((model) => ({
    value: model.id,
    label: model.label.replace(/ (text|image) to video$/, ""),
    group: KIND_GROUP[model.kind],
  }));

const keySaved = createStore(0);
const readKey = () => localStorage.getItem(FAL_KEY) ?? "";

export const useFalKey = () => useSyncExternalStore(keySaved.subscribe, readKey, () => "");

export function Composer({ onSubmitted }: { onSubmitted?(): void }) {
  const value = useStore(settings);
  const pending = useStore(jobs).some((job) => job.phase === "submitting");
  const falKey = useFalKey();
  const [problem, setProblem] = useState<string | null>(null);
  const [image, setImage] = useState<Clip | null>(null);
  const [picking, setPicking] = useState(false);
  const prompt = useRef<HTMLTextAreaElement>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const { model, input } = resolve(value);
  const isImage = model.kind === "text-to-image";

  function update(change: Partial<Settings>) {
    settings.set((current) => ({ ...current, ...change }));
    setProblem(null);
  }

  function changeKey(next: string) {
    localStorage.setItem(FAL_KEY, next.trim());
    keySaved.set((count) => count + 1);
    setProblem(null);
  }

  async function submit() {
    if (!input.prompt) {
      setProblem(isImage ? "Describe the image first." : "Describe the shot first.");
      prompt.current?.focus();
      return;
    }
    if (!falKey) {
      setProblem("Add your fal.ai key to generate.");
      setKeyOpen(true);
      return;
    }
    if (model.kind === "image-to-video" && !image) {
      setProblem("This model starts from an image. Choose one.");
      setPicking(true);
      return;
    }
    const imageUrl = model.kind === "image-to-video" && image ? await imageDataUrl(image.blob) : undefined;
    startJob({ modelId: model.id, input: imageUrl ? { ...input, imageUrl } : input }, model.label);
    onSubmitted?.();
  }

  const preset = CAMERA_PRESETS.find((entry) => entry.id === value.presetId) ?? null;

  return (
    <form
      aria-label="Generate"
      className="glass has-[textarea:focus-visible]:outline-accent grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-lg p-2 has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label htmlFor="prompt" className="sr-only">
        Prompt
      </label>
      <textarea
        id="prompt"
        ref={prompt}
        data-prompt
        rows={1}
        value={value.prompt}
        onChange={(event) => {
          update({ prompt: event.target.value });
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            submit();
          }
        }}
        placeholder={isImage ? "Describe the image…" : "Describe the shot…"}
        aria-invalid={problem !== null && !input.prompt}
        className="text-field text-text placeholder:text-faint md:text-body col-span-2 row-start-1 field-sizing-content max-h-36 min-h-12 w-full resize-none bg-transparent px-2 pt-2 pb-1 outline-none"
      />
      <p
        aria-live="polite"
        className={`text-meta text-text col-span-2 row-start-2 px-2 ${problem ? "" : "sr-only"}`}
      >
        {problem}
      </p>
      <div className="fade-x no-scrollbar col-start-1 row-start-3 -m-1 flex min-w-0 items-center gap-1.5 overflow-x-auto p-1 md:flex-wrap md:overflow-visible">
        <ChipMenu
          label="Model"
          display={MODEL_OPTIONS.find((option) => option.value === model.id)?.label ?? model.label}
          options={MODEL_OPTIONS}
          value={model.id}
          onChange={(modelId) => {
            update({ modelId });
          }}
          width="w-60"
        />
        {model.kind === "image-to-video" && (
          <StartImage image={image} onChange={setImage} open={picking} setOpen={setPicking} />
        )}
        {!isImage && (
          <ChipMenu
            label="Duration"
            display={`${input.durationS}s`}
            options={model.durations.map((seconds) => ({
              value: seconds,
              label: seconds === 1 ? "1 second" : `${seconds} seconds`,
            }))}
            value={input.durationS}
            onChange={(durationS) => {
              update({ durationS });
            }}
            width="w-36"
          />
        )}
        <ChipMenu
          label="Aspect"
          display={input.aspect}
          options={model.aspects.map((aspect) => ({ value: aspect, label: aspect }))}
          value={input.aspect}
          onChange={(aspect) => {
            update({ aspect });
          }}
          width="w-32"
        />
        {model.resolutions.length > 1 && (
          <ChipMenu
            label="Resolution"
            display={input.resolution}
            options={model.resolutions.map((resolution) => ({ value: resolution, label: resolution }))}
            value={input.resolution}
            onChange={(resolution) => {
              update({ resolution });
            }}
            width="w-32"
          />
        )}
        {!isImage && (
          <ChipMenu
            label="Camera move"
            display={preset?.label ?? "Camera"}
            options={[
              { value: "", label: "No camera move" },
              ...CAMERA_PRESETS.map((entry) => ({ value: entry.id, label: entry.label })),
            ]}
            value={preset?.id ?? ""}
            onChange={(id) => {
              const next = CAMERA_PRESETS.find((entry) => entry.id === id) ?? null;
              update({ prompt: withPreset(value.prompt, preset, next), presetId: next?.id ?? null });
            }}
          />
        )}
        <ChipPopover
          open={keyOpen}
          onOpenChange={setKeyOpen}
          label={falKey ? "fal.ai key saved" : "Add your fal.ai key"}
          title="fal.ai key"
          triggerClass={`${chip(false)} relative`}
          trigger={
            <>
              <span className="hidden sm:inline">fal key</span>
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${falKey ? "bg-accent" : "bg-faint"}`}
              />
            </>
          }
        >
          <KeyField
            label="Your fal.ai key"
            placeholder="Paste the key"
            description="Kept in this browser."
            value={falKey}
            onChange={changeKey}
          />
        </ChipPopover>
      </div>
      <button type="submit" className={`${button("primary", "sm")} col-start-2 row-start-3 self-end`}>
        {pending && <span className="spinner size-3.5" />}
        Generate
      </button>
    </form>
  );
}
