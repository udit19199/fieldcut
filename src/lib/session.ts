"use client";

import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { type AgentEvent, runAgent } from "./agent";
import type { AgentStep, ChatItem, Clip, Editor, HookVariant, ModelId, TimelineState } from "./contract";
import { createEditor } from "./filmcraft";
import { type LabResult, runLab } from "./hooklab";

type Range = { startS: number; endS: number } | null;

export type SessionLink = {
  editor(): Editor | null;
  busy(): boolean;
  act<T>(busy: "busy" | "exporting", job: (editor: Editor, signal: AbortSignal) => Promise<T>): Promise<T>;
  track(step: AgentStep): void;
  openClip(editor: Editor, clip: Clip): Promise<void>;
  cutHooks(editor: Editor, signal: AbortSignal, brief: string): Promise<LabResult>;
  variant(id: string): Uint8Array | undefined;
  exportRange(editor: Editor, range: Range, onProgress: (done: number) => void): Promise<Blob>;
};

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
  link: SessionLink;
};

type SampleFacts = { brief: string; shots: { start: number; end: number; description: string }[] };

const KEY_STORE = "fieldcut.opencode-key";

export function useEditSession(): EditSession {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const projectsRef = useRef(new Map<string, Uint8Array>());
  const shotsRef = useRef<string | null>(null);
  const sessionRef = useRef("");
  const historyRef = useRef<Uint8Array[]>([]);
  const busyRef = useRef(false);

  const [status, setStatus] = useState<EditSession["status"]>("loading");
  const [clip, setClip] = useState<Clip | null>(null);
  const [timeline, setTimeline] = useState<TimelineState | null>(null);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [model, setModel] = useState<ModelId>("deepseek-v4.1-flash");
  const [userKey, setKey] = useState("");
  const [brief, setBrief] = useState("");
  const [variants, setVariants] = useState<HookVariant[]>([]);
  const [rankedBy, setRankedBy] = useState<EditSession["rankedBy"]>(null);
  const [rationale, setRationale] = useState<string | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<number | null>(null);

  useEffect(() => {
    setKey(localStorage.getItem(KEY_STORE) ?? "");
    const frame = frameRef.current;
    if (!frame) return;
    let live = true;
    createEditor(frame).then(
      (editor) => {
        if (!live) return;
        editorRef.current = editor;
        setStatus("ready");
      },
      (error: unknown) =>
        setItems([{ kind: "error", id: "editor", text: `The editor did not start: ${String(error)}` }]),
    );
    return () => {
      live = false;
      abortRef.current?.abort();
    };
  }, []);

  const push = useCallback((item: ChatItem) => setItems((list) => [...list, item]), []);

  const work = useCallback(
    async (busy: "busy" | "exporting", job: (editor: Editor, signal: AbortSignal) => Promise<void>) => {
      const editor = editorRef.current;
      if (!editor) return;
      const abort = new AbortController();
      abortRef.current = abort;
      busyRef.current = true;
      setStatus(busy);
      try {
        await job(editor, abort.signal);
        setTimeline(await editor.inspect());
      } catch (error) {
        if (!abort.signal.aborted) {
          push({
            kind: "error",
            id: crypto.randomUUID(),
            text: error instanceof Error ? error.message : String(error),
          });
        }
      } finally {
        busyRef.current = false;
        setStatus("ready");
      }
    },
    [push],
  );

  const act = useCallback(
    async <T>(busy: "busy" | "exporting", job: (editor: Editor, signal: AbortSignal) => Promise<T>) => {
      const editor = editorRef.current;
      if (!editor) throw new Error("The editor has not started yet.");
      const abort = new AbortController();
      abortRef.current = abort;
      busyRef.current = true;
      setStatus(busy);
      if (busy === "busy") setExportUrl(null);
      try {
        const result = await job(editor, abort.signal);
        setTimeline(await editor.inspect());
        return result;
      } finally {
        busyRef.current = false;
        setStatus("ready");
      }
    },
    [],
  );

  const onEvent = useCallback((event: AgentEvent) => {
    if (event.type === "plan") {
      setItems((list) => [...list, { kind: "plan", id: crypto.randomUUID(), items: event.items }]);
    } else if (event.type === "say") {
      setItems((list) => [
        ...list,
        {
          kind: "assistant",
          id: crypto.randomUUID(),
          text: event.text,
          model: event.model,
          servedBy: event.servedBy,
        },
      ]);
    } else {
      setItems((list) => {
        const item: ChatItem = { kind: "step", id: event.step.id, step: event.step };
        return list.some((entry) => entry.id === item.id)
          ? list.map((entry) => (entry.id === item.id ? item : entry))
          : [...list, item];
      });
    }
  }, []);

  const openClip = useCallback(async (editor: Editor, next: Clip) => {
    sessionRef.current = crypto.randomUUID();
    projectsRef.current.clear();
    historyRef.current = [];
    setOriginalUrl((url) => {
      if (url) URL.revokeObjectURL(url);
      return null;
    });
    shotsRef.current = null;
    setItems([]);
    setVariants([]);
    setRankedBy(null);
    setRationale(null);
    setExportUrl(null);
    setBrief("");
    if (next.source === "sample") {
      const facts = (await (await fetch(`/samples/${next.id}.json`)).json()) as SampleFacts;
      setBrief(facts.brief);
      shotsRef.current = facts.shots
        .map((shot) => `${shot.start}-${shot.end} s: ${shot.description}`)
        .join("\n");
    }
    await editor.load(next);
    setClip(next);
    setOriginalUrl(URL.createObjectURL(next.blob));
  }, []);

  const loadClip = useCallback(
    (next: Clip) => work("busy", (editor) => openClip(editor, next)),
    [work, openClip],
  );

  const send = useCallback(
    (text: string) => {
      push({ kind: "user", id: crypto.randomUUID(), text });
      work("busy", async (editor, signal) => {
        setExportUrl(null);
        historyRef.current.push(await editor.snapshot());
        await runAgent({
          editor,
          instruction: text,
          model,
          session: sessionRef.current,
          userKey,
          context: shotsRef.current ? `Shots in the source video:\n${shotsRef.current}` : "",
          maxTurns: 14,
          signal,
          emit: onEvent,
        });
      });
    },
    [model, userKey, onEvent, push, work],
  );

  const lab = useCallback(
    async (editor: Editor, signal: AbortSignal, labBrief: string) => {
      setRankedBy(null);
      setRationale(null);
      projectsRef.current.clear();
      setVariants((old) => {
        for (const variant of old) {
          if (variant.videoUrl) URL.revokeObjectURL(variant.videoUrl);
          if (variant.posterUrl) URL.revokeObjectURL(variant.posterUrl);
        }
        return [];
      });
      const result = await runLab({
        editor,
        model,
        session: sessionRef.current,
        userKey,
        brief: labBrief,
        shots: shotsRef.current,
        signal,
        projects: projectsRef.current,
        update: setVariants,
      });
      setRankedBy(result.rankedBy);
      setRationale(result.rationale);
      return result;
    },
    [model, userKey],
  );

  const cutHooks = useCallback(
    () =>
      work("busy", async (editor, signal) => {
        await lab(editor, signal, brief);
      }),
    [brief, lab, work],
  );

  const applyVariant = useCallback(
    (id: string) =>
      work("busy", async (editor) => {
        const project = projectsRef.current.get(id);
        if (!project) return;
        setExportUrl(null);
        await editor.restore(project);
      }),
    [work],
  );

  const exportRange = useCallback(
    async (editor: Editor, range: Range, onProgress: (done: number) => void) => {
      setExportProgress(0);
      const video = await editor
        .exportMp4(range, (done) => {
          setExportProgress(done);
          onProgress(done);
        })
        .finally(() => setExportProgress(null));
      const next = URL.createObjectURL(video);
      setExportUrl((url) => {
        if (url) URL.revokeObjectURL(url);
        return next;
      });
      return video;
    },
    [],
  );

  const exportMp4 = useCallback(
    () =>
      work("exporting", async (editor) => {
        await exportRange(editor, null, () => undefined);
      }),
    [work, exportRange],
  );

  return {
    frameRef,
    status,
    clip,
    timeline,
    items,
    model,
    setModel,
    userKey,
    setUserKey(key) {
      localStorage.setItem(KEY_STORE, key);
      setKey(key);
    },
    send,
    stop: () => abortRef.current?.abort(),
    undo: () =>
      work("busy", async (editor) => {
        setExportUrl(null);
        const before = historyRef.current.pop();
        if (before) await editor.restore(before);
        else await editor.undo();
      }),
    loadClip,
    brief,
    setBrief,
    variants,
    rankedBy,
    rationale,
    cutHooks,
    applyVariant,
    originalUrl,
    exportUrl,
    exportProgress,
    exportMp4,
    link: {
      editor: () => editorRef.current,
      busy: () => busyRef.current,
      act,
      track: (step) => onEvent({ type: "step", step }),
      openClip,
      cutHooks: lab,
      variant: (id) => projectsRef.current.get(id),
      exportRange,
    },
  };
}
