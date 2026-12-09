"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, use, useSyncExternalStore } from "react";
import { EditView } from "@/components/edit/edit-view";
import type { AgentStep, ChatItem, HookVariant, JsonObject } from "@/lib/contract";
import type { RestoredRun } from "@/lib/saved-run";
import { readRun, saveRun } from "@/lib/saved-run";
import type { EditSession } from "@/lib/session";

const frame = "/samples/car-fragrance.jpg";
const video = "/samples/car-fragrance.mp4";
const served = "accounts/fireworks/models/glm-5p3-flash";
const step = (
  id: string,
  tool: string,
  args: JsonObject,
  status: AgentStep["status"],
  extra: Partial<AgentStep> = {},
): AgentStep => ({
  id,
  tool,
  args,
  status,
  model: "deepseek-v4.1-flash",
  servedBy: served,
  ...extra,
});

const items: ChatItem[] = [
  { kind: "user", id: "1", text: "Cut the first 2 seconds and add the title FRESH DRIVE" },
  {
    kind: "plan",
    id: "2",
    items: [
      "Trim the first 2 seconds of the opening shot",
      "Add the title FRESH DRIVE at the start",
      "Check a frame to confirm",
    ],
  },
  { kind: "step", id: "3", step: step("s1", "trim_clip", { clip: 1, source_in_s: 2 }, "ok", { ms: 412 }) },
  {
    kind: "step",
    id: "4",
    step: step("s2", "add_text", { text: "FRESH DRIVE", start_s: 0, end_s: 3 }, "error", {
      ms: 96,
      result: "Title track is locked",
    }),
  },
  {
    kind: "step",
    id: "5",
    step: step("s3", "add_text", { text: "FRESH DRIVE", start_s: 0, end_s: 3, track: 2 }, "ok", { ms: 362 }),
  },
  {
    kind: "step",
    id: "6",
    step: step("s4", "check_frame", { seconds: 1.5 }, "ok", { ms: 297, frameUrl: frame }),
  },
  {
    kind: "assistant",
    id: "7",
    text: "Trimmed the first 2 seconds and added FRESH DRIVE from 0 to 3 seconds on a free track.",
    model: "deepseek-v4.1-flash",
    servedBy: served,
  },
  { kind: "user", id: "8", text: "Make it warmer" },
  { kind: "plan", id: "9", items: ["Warm the grade on every clip", "Check a frame"] },
  { kind: "step", id: "10", step: step("s5", "grade", { temperature: 30 }, "running") },
  { kind: "error", id: "11", text: "The model took too long to answer." },
  { kind: "undone", id: "12", text: "Cut the first 2 seconds and add the title FRESH DRIVE" },
];

const hook = (picture: string, text: string) => ({
  picture,
  on_screen_text: text,
  speech: "none",
  sound: "Original track",
});

const ranked: HookVariant[] = [
  {
    id: "a",
    label: "Opening A",
    idea: "Open on the smiling woman in the library, then cut to the car.",
    status: "ranked",
    rank: 2,
    standing: { wins: 1, ties: 0, losses: 1 },
    videoUrl: video,
    posterUrl: frame,
    steps: [],
    hook: hook("Smile to camera in the library", "Calm after the commute"),
  },
  {
    id: "b",
    label: "Opening B",
    idea: "Ask what the car smells like over the red tail light close-up.",
    status: "ranked",
    rank: 1,
    standing: { wins: 2, ties: 0, losses: 0 },
    videoUrl: video,
    posterUrl: frame,
    steps: [],
    hook: hook("Red tail light close-up", "What does your car smell like?"),
  },
  {
    id: "c",
    label: "Opening C",
    idea: "Lead with buy one, get one free over the highway shot.",
    status: "ranked",
    rank: 3,
    standing: { wins: 0, ties: 0, losses: 2 },
    videoUrl: video,
    posterUrl: frame,
    steps: [],
    hook: hook("Mountain highway at golden hour", "Buy one, get one free"),
  },
];

const cutting: HookVariant[] = [
  { ...(ranked[0] as HookVariant), status: "ready", rank: null },
  {
    id: "b",
    label: "Opening B",
    idea: "Ask what the car smells like over the red tail light close-up.",
    status: "cutting",
    rank: null,
    videoUrl: null,
    posterUrl: null,
    hook: null,
    steps: [
      step("h1", "get_timeline", {}, "ok", { ms: 40 }),
      step("h2", "move_clip", { clip: 3, to_s: 0 }, "ok", { ms: 220 }),
      step("h3", "trim_clip", { clip: 3, end_s: 3 }, "error", { ms: 80 }),
      step("h4", "add_text", { text: "What does your car smell like?" }, "running"),
    ],
  },
  {
    id: "c",
    label: "Opening C",
    idea: "Lead with buy one, get one free over the highway shot.",
    status: "cutting",
    rank: null,
    videoUrl: null,
    posterUrl: null,
    hook: null,
    steps: [],
  },
];

const projects = new Map<string, Uint8Array>([
  ["a", new Uint8Array([1])],
  ["b", new Uint8Array([2])],
  ["c", new Uint8Array([3])],
]);
const link = {
  editor: () => null,
  busy: () => false,
  act: () => Promise.reject(new Error("fixture")),
  track() {},
  openClip: async () => {},
  cutHooks: () => Promise.reject(new Error("fixture")),
  variant: (id: string) => projects.get(id),
  keepVariant: (id: string, project: Uint8Array) => {
    projects.set(id, project);
  },
  exportRange: () => Promise.reject(new Error("fixture")),
  deliver: () => Promise.reject(new Error("fixture")),
} as EditSession["link"];
const linkState = { relay: "connecting", client: null, lastCallAt: null } as const;
const agent: EditSession["agent"] = {
  get: () => linkState,
  subscribe: () => () => undefined,
  connect() {},
  resume() {},
  stop() {},
  reset() {},
};
const still = () => () => undefined;
let reading: Promise<RestoredRun | null> | null = null;
const readSaved = () => (reading ??= readRun("c", projects));
const cutHooks = () =>
  saveRun(
    "c",
    { variants: ranked, rankedBy: "attentiongrab", rationale: "The question hook wins." },
    projects,
  ).then(() => undefined);

function Fixture() {
  const params = useSearchParams();
  const state = params.get("state") ?? "chat";
  const lab = state.startsWith("hooks");
  const session: EditSession = {
    frameRef: () => () => undefined,
    status: state === "exporting" ? "exporting" : state === "hooks-cutting" ? "busy" : "ready",
    clip: {
      id: "c",
      name: "car-fragrance.mp4",
      blob: new Blob([]),
      durationS: 19.5,
      width: 1280,
      height: 720,
      source: "sample",
      createdAt: 0,
    },
    timeline: { durationS: 17.53, fps: 30, width: 1280, height: 720, video: [], audio: [], titles: [] },
    items: lab ? [] : items,
    error: null,
    model: "deepseek-v4.1-flash",
    setModel() {},
    userKey: "",
    setUserKey() {},
    send: async () => {},
    stop() {},
    undo() {},
    loadClip: async () => true,
    brief:
      "Tarnwick Drive Clip is a slim vent-clip car freshener with a slow-release cedar and citrus scent that lasts 60 days.",
    setBrief() {},
    variants: state === "hooks-cutting" ? cutting : lab ? ranked : [],
    rankedBy:
      state === "hooks" ? (params.get("ranker") === "open-model" ? "open-model" : "attentiongrab") : null,
    rationale:
      state === "hooks"
        ? "The question hook makes the viewer answer in their head in the first second."
        : state === "hooks-unranked"
          ? "Ranking failed: AttentionGrab returned 503 and the open model did not answer."
          : null,
    applyVariant() {},
    originalUrl: video,
    exportUrl: state === "export" ? video : null,
    exportProgress: state === "exporting" ? 0.42 : null,
    versions: () => [],
    referenceFrame: async () => frame,
    exportMp4() {},
    preview: state === "edited" ? { url: frame, seconds: 1.5 } : null,
    link,
    agent,
    cutHooks,
    savedRun:
      useSyncExternalStore(
        still,
        () => true,
        () => false,
      ) && state === "chat"
        ? use(readSaved())
        : null,
  };
  return <EditView session={session} />;
}

export default function Page() {
  return (
    <Suspense>
      <Fixture />
    </Suspense>
  );
}
