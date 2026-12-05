"use client";

import { type RefObject, useRef } from "react";
import type { ChatItem, Clip, HookVariant, ModelId, TimelineState } from "./contract";

export type EditSession = {
  frameRef: RefObject<HTMLIFrameElement | null>;
  status: "loading" | "ready" | "busy" | "exporting";
  clip: Clip | null;
  timeline: TimelineState | null;
  items: ChatItem[];
  model: ModelId;
  setModel(model: ModelId): void;
  userKey: string;
  setUserKey(key: string): void;
  send(text: string): void;
  stop(): void;
  undo(): void;
  loadClip(clip: Clip): void;
  brief: string;
  setBrief(brief: string): void;
  variants: HookVariant[];
  rankedBy: "attentiongrab" | "open-model" | null;
  rationale: string | null;
  cutHooks(): void;
  applyVariant(id: string): void;
  originalUrl: string | null;
  exportUrl: string | null;
  exportProgress: number | null;
  exportMp4(): void;
};

export function useEditSession(): EditSession {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  return {
    frameRef,
    status: "loading",
    clip: null,
    timeline: null,
    items: [],
    model: "deepseek-v4.1-flash",
    setModel() {},
    userKey: "",
    setUserKey() {},
    send() {},
    stop() {},
    undo() {},
    loadClip() {},
    brief: "",
    setBrief() {},
    variants: [],
    rankedBy: null,
    rationale: null,
    cutHooks() {},
    applyVariant() {},
    originalUrl: null,
    exportUrl: null,
    exportProgress: null,
    exportMp4() {},
  };
}
