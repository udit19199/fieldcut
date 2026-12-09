"use client";

import { createLocalStorage } from "@ui-sdk/core";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import type { AgentEvent } from "./agent";
import { frameDataUrl, runAgent } from "./agent";
import type { AgentLink } from "./agent/link";
import { createAgentLink } from "./agent/link";
import type {
  AgentStep,
  ChatItem,
  Clip,
  Editor,
  HookVariant,
  JsonObject,
  JsonValue,
  ModelId,
  TimelineState,
} from "./contract";
import { createEditor, forwardSaves } from "./filmcraft";
import type { LabResult } from "./hooklab";
import { runLab } from "./hooklab";
import type { RestoredRun } from "./saved-run";
import { readRun, saveRun } from "./saved-run";
import type { EditEntry, VersionNode } from "./versions";
import { createVersions } from "./versions";

type Range = { startS: number; endS: number } | null;

export interface Preview {
  url: string;
  seconds: number;
}

export interface SessionLink {
  editor(): Editor | null;
  busy(): boolean;
  act<T>(busy: "busy" | "exporting", job: (editor: Editor, signal: AbortSignal) => Promise<T>): Promise<T>;
  track(step: AgentStep): void;
  openClip(editor: Editor, clip: Clip): Promise<void>;
  cutHooks(editor: Editor, signal: AbortSignal, brief: string): Promise<LabResult>;
  variant(id: string): Uint8Array | undefined;
  keepVariant(id: string, project: Uint8Array): void;
  exportRange(editor: Editor, range: Range, onProgress: (done: number) => void): Promise<Blob>;
  deliver(video: Blob): Promise<JsonObject>;
}

export interface EditSession {
  frameRef(frame: HTMLIFrameElement): () => void;
  status: "loading" | "ready" | "busy" | "exporting";
  clip: Clip | null;
  timeline: TimelineState | null;
  items: ChatItem[];
  error: string | null;
  model: ModelId;
  setModel(model: ModelId): void;
  userKey: string;
  setUserKey(key: string): void;
  send(text: string): Promise<void>;
  stop(): void;
  undo(): void;
  loadClip(clip: Clip): Promise<boolean>;
  brief: string;
  setBrief(brief: string): void;
  variants: HookVariant[];
  savedRun: RestoredRun | null;
  rankedBy: "attentiongrab" | "open-model" | null;
  rationale: string | null;
  cutHooks(): Promise<void>;
  applyVariant(id: string, label: string): void;
  originalUrl: string | null;
  preview: Preview | null;
  exportUrl: string | null;
  exportProgress: number | null;
  exportMp4(): void;
  versions(): VersionNode[];
  referenceFrame(): Promise<string>;
  link: SessionLink;
  agent: AgentLink;
}

interface SampleFacts {
  brief: string;
  shots: { start: number; end: number; description: string }[];
}

const keyStore = createLocalStorage("fieldcut.opencode-key");

const readKey = () => keyStore.get() ?? "";

const REFERENCE_EDGE = 1280;

const IDS = new Set(["id", "clip", "fromClip", "toClip"]);

const shape = (timeline: TimelineState) =>
  JSON.stringify(timeline, (key: string, value: JsonValue) => (IDS.has(key) ? undefined : value));

export function useEditSession(): EditSession {
  const editorRef = useRef<Editor | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const projectsRef = useRef(new Map<string, Uint8Array>());
  const shotsRef = useRef<string | null>(null);
  const sessionRef = useRef("");
  const historyRef = useRef<{ project: Uint8Array; text: string }[]>([]);
  const loadedRef = useRef("");
  const clipRef = useRef<Clip | null>(null);
  const busyRef = useRef(false);
  const selfRef = useRef<EditSession>(null);

  const [status, setStatus] = useState<EditSession["status"]>("loading");
  const [clip, setClip] = useState<Clip | null>(null);
  const [timeline, setTimeline] = useState<TimelineState | null>(null);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [model, setModel] = useState<ModelId>("deepseek-v4.1-flash");
  const userKey = useSyncExternalStore(keyStore.subscribe, readKey, () => "");
  const [brief, setBriefState] = useState("");
  const briefRef = useRef("");
  const [variants, setVariants] = useState<HookVariant[]>([]);
  const [savedRun, setSavedRun] = useState<RestoredRun | null>(null);
  const [rankedBy, setRankedBy] = useState<EditSession["rankedBy"]>(null);
  const [rationale, setRationale] = useState<string | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const setBrief = useCallback((next: string) => {
    briefRef.current = next;
    setBriefState(next);
  }, []);
  const [ready] = useState(() => {
    const gate = Promise.withResolvers<void>();
    gate.promise.catch(() => {});
    return gate;
  });
  const [agent] = useState(() => createAgentLink(() => selfRef.current as EditSession));
  const [lineage] = useState(() => createVersions());

  const referenceFrame = useCallback(async () => {
    const editor = editorRef.current;
    if (!editor) {
      throw new Error("The editor has not started yet.");
    }
    return await frameDataUrl(await editor.frame(0), REFERENCE_EDGE);
  }, []);

  const frameRef = useCallback(
    (frame: HTMLIFrameElement) => {
      let live = true;
      const stopSaves = forwardSaves(frame);
      createEditor(frame).then(
        (editor) => {
          if (!live) {
            return;
          }
          editorRef.current = editor;
          ready.resolve();
          setStatus("ready");
          agent.resume();
        },
        (error_: Error) => {
          const text = `The editor did not start: ${error_.message}`;
          setItems([{ kind: "error", id: "editor", text }]);
          setError(text);
          ready.reject(new Error(`${text}. Reload the page to try again.`));
        },
      );
      return () => {
        live = false;
        stopSaves();
        abortRef.current?.abort();
        agent.stop();
      };
    },
    [ready, agent],
  );

  const push = useCallback((item: ChatItem) => {
    setItems((list) => [...list, item]);
  }, []);

  const showPreview = useCallback(async (editor: Editor, next: TimelineState) => {
    const edited = shape(next) !== loadedRef.current;
    const title = next.titles[0];
    const seconds = title ? (title.startS + title.endS) / 2 : Math.min(1, next.durationS / 2);
    const url = edited ? URL.createObjectURL(await editor.frame(seconds)) : null;
    setPreview((old) => {
      if (old) {
        URL.revokeObjectURL(old.url);
      }
      return url ? { url, seconds } : null;
    });
  }, []);

  const settle = useCallback(
    async (editor: Editor, busy: "busy" | "exporting") => {
      const next = await editor.inspect();
      setTimeline(next);
      if (busy === "busy") {
        showPreview(editor, next).catch(() => {
          setPreview(null);
        });
      }
    },
    [showPreview],
  );

  const work = useCallback(
    async (busy: "busy" | "exporting", job: (editor: Editor, signal: AbortSignal) => Promise<void>) => {
      const editor = editorRef.current;
      if (!editor) {
        return;
      }
      const abort = new AbortController();
      abortRef.current = abort;
      busyRef.current = true;
      setStatus(busy);
      setError(null);
      try {
        await job(editor, abort.signal);
      } catch (error_) {
        if (!abort.signal.aborted) {
          const text = error_ instanceof Error ? error_.message : String(error_);
          push({ kind: "error", id: crypto.randomUUID(), text });
          setError(text);
        }
      }
      await settle(editor, busy).finally(() => {
        busyRef.current = false;
        setStatus("ready");
      });
    },
    [push, settle],
  );

  const act = useCallback(
    async <T>(busy: "busy" | "exporting", job: (editor: Editor, signal: AbortSignal) => Promise<T>) => {
      const editor = editorRef.current;
      if (!editor) {
        throw new Error("The editor has not started yet.");
      }
      const abort = new AbortController();
      abortRef.current = abort;
      busyRef.current = true;
      setStatus(busy);
      if (busy === "busy") {
        setExportUrl(null);
        historyRef.current = [];
      }
      return await job(editor, abort.signal)
        .then(async (result) => {
          await settle(editor, busy);
          return result;
        })
        .finally(() => {
          busyRef.current = false;
          setStatus("ready");
        });
    },
    [settle],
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

  const openClip = useCallback(
    async (editor: Editor, next: Clip) => {
      sessionRef.current = crypto.randomUUID();
      projectsRef.current.clear();
      historyRef.current = [];
      setOriginalUrl((url) => {
        if (url) {
          URL.revokeObjectURL(url);
        }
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
        const facts: SampleFacts = await (await fetch(`/samples/${next.id}.json`)).json();
        setBrief(facts.brief);
        shotsRef.current = facts.shots
          .map((shot) => `${shot.start}-${shot.end} s: ${shot.description}`)
          .join("\n");
      }
      loadedRef.current = shape(await editor.load(next));
      lineage.add("load", next.name);
      clipRef.current = next;
      setClip(next);
      setOriginalUrl(URL.createObjectURL(next.blob));
      setSavedRun(await readRun(next.id, projectsRef.current));
    },
    [setBrief, lineage],
  );

  const loadClip = useCallback(
    async (next: Clip) => {
      await ready.promise;
      await work("busy", async (editor) => await openClip(editor, next));
      return clipRef.current === next;
    },
    [ready, work, openClip],
  );

  const send = useCallback(
    async (text: string) => {
      push({ kind: "user", id: crypto.randomUUID(), text });
      return await work("busy", async (editor, signal) => {
        setExportUrl(null);
        const was = shape(await editor.inspect());
        historyRef.current.push({ project: await editor.snapshot(), text });
        const edits: EditEntry[] = [];
        const editing = new Set(editor.tools.map((tool) => tool.name));
        const emit = (event: AgentEvent) => {
          if (event.type === "step" && event.step.status === "ok" && editing.has(event.step.tool)) {
            edits.push({
              tool: event.step.tool,
              args: event.step.args,
              instruction: text,
              at: Date.now(),
            });
          }
          onEvent(event);
        };
        await runAgent({
          editor,
          instruction: text,
          model,
          session: sessionRef.current,
          userKey,
          context: shotsRef.current ? `Shots in the source video:\n${shotsRef.current}` : "",
          maxTurns: 14,
          signal,
          emit,
        }).finally(async () => {
          if (shape(await editor.inspect()) === was) {
            historyRef.current.pop();
          } else {
            lineage.add("edit", text, edits);
          }
        });
      });
    },
    [model, userKey, onEvent, push, work, lineage],
  );

  const lab = useCallback(
    async (editor: Editor, signal: AbortSignal, labBrief: string) => {
      setRankedBy(null);
      setRationale(null);
      setVariants((old) => {
        for (const variant of old) {
          if (variant.videoUrl) {
            URL.revokeObjectURL(variant.videoUrl);
          }
          if (variant.posterUrl) {
            URL.revokeObjectURL(variant.posterUrl);
          }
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
      }).catch((error_: Error) => {
        setVariants((list) =>
          list.map((variant) => (variant.status === "cutting" ? { ...variant, status: "failed" } : variant)),
        );
        throw error_;
      });
      setRankedBy(result.rankedBy);
      setRationale(result.rationale);
      if (clipRef.current) {
        saveRun(clipRef.current.id, result, projectsRef.current).then(setSavedRun);
      }
      return result;
    },
    [model, userKey],
  );

  const cutHooks = useCallback(
    async () =>
      await work("busy", async (editor, signal) => {
        await lab(editor, signal, briefRef.current);
      }),
    [lab, work],
  );

  const applyVariant = useCallback(
    async (id: string, label: string) =>
      await work("busy", async (editor) => {
        const project = projectsRef.current.get(id);
        if (!project) {
          throw new Error(`${label} is no longer in this tab. Cut new hooks.`);
        }
        setExportUrl(null);
        historyRef.current.push({ project: await editor.snapshot(), text: `Use ${label}` });
        await editor.restore(project);
        lineage.add("variant", label);
      }),
    [work, lineage],
  );

  const exportRange = useCallback(
    async (editor: Editor, range: Range, onProgress: (done: number) => void) => {
      setExportProgress(0);
      const video = await editor
        .exportMp4(range, (done) => {
          setExportProgress(done);
          onProgress(done);
        })
        .finally(() => {
          setExportProgress(null);
        });
      const next = URL.createObjectURL(video);
      setExportUrl((url) => {
        if (url) {
          URL.revokeObjectURL(url);
        }
        return next;
      });
      return video;
    },
    [],
  );

  const exportMp4 = useCallback(
    async () =>
      await work("exporting", async (editor) => {
        await exportRange(editor, null, () => {});
      }),
    [work, exportRange],
  );

  const session: EditSession = {
    frameRef,
    status,
    clip,
    timeline,
    items,
    error,
    model,
    setModel,
    userKey,
    setUserKey: keyStore.set,
    send,
    stop: () => abortRef.current?.abort(),
    undo: async () =>
      await work("busy", async (editor) => {
        setExportUrl(null);
        const before = historyRef.current.pop();
        const undone = (text: string) => {
          push({ kind: "undone", id: crypto.randomUUID(), text });
        };
        if (before) {
          await editor.restore(before.project);
          undone(before.text);
          return;
        }
        const was = shape(await editor.inspect());
        if (shape(await editor.undo()) !== was) {
          undone("the last edit");
        }
      }),
    loadClip,
    brief,
    setBrief,
    variants,
    savedRun,
    rankedBy,
    rationale,
    cutHooks,
    applyVariant,
    originalUrl,
    preview,
    exportUrl,
    exportProgress,
    exportMp4,
    versions: () => lineage.nodes(),
    referenceFrame,
    link: {
      editor: () => editorRef.current,
      busy: () => busyRef.current,
      act,
      track: (step) => {
        onEvent({ type: "step", step });
      },
      openClip,
      cutHooks: lab,
      variant: (id) => projectsRef.current.get(id),
      keepVariant: (id, project) => projectsRef.current.set(id, project),
      exportRange,
      deliver: async () => ({
        where:
          "The MP4 stays in the editor tab. The person downloads it from the Export panel; it is not uploaded anywhere.",
      }),
    },
    agent,
  };
  selfRef.current = session;
  return session;
}
