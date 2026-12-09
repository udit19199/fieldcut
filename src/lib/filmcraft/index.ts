import type { Clip, Editor, JsonObject, TimelineState, ToolResult } from "../contract";
import { Engine, sleep } from "./engine";
import { exportMp4, frame } from "./media";
import { buildStory } from "./story";
import { parseCall, runCall, toolSpecs } from "./tools";
import type { FilmcraftApi } from "./types";
import { tidyWorkspace } from "./workspace";

const STARTUP_TIMEOUT_MS = 180_000;
const SNAPSHOT_PATH = "/snapshots/snapshot.fcproj";

const waitForWindow = async (host: HTMLIFrameElement): Promise<{ win: Window; api: FilmcraftApi }> => {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  for (;;) {
    const win = host.contentWindow;
    const api = win?.filmcraft;
    if (win && api && win.filmcraftLoad?.readyMs !== undefined) {
      return { win, api };
    }
    if (Date.now() > deadline) {
      throw new Error("FilmCraft did not start inside the iframe");
    }
    await sleep(100);
  }
};

const extensionOf = (type: string): string =>
  type.includes("webm") ? "webm" : type.includes("quicktime") ? "mov" : "mp4";

const painted = (host: HTMLIFrameElement): boolean =>
  document.visibilityState === "visible" && host.getBoundingClientRect().right > 0;

const shown = async (host: HTMLIFrameElement): Promise<void> =>
  await new Promise((resolve) => {
    const check = () => {
      if (!painted(host)) {
        return;
      }
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("resize", check);
      resolve();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("resize", check);
    check();
  });

const INTERNAL_FILES = /^(s\d+\.jpg|frame\.png|a\.m4a|grade\.cube|snapshot\.fcproj)$/;

interface SaveMessage {
  type: "filmcraft:save";
  name: string;
  bytes: ArrayBuffer;
}

export const forwardSaves = (host: HTMLIFrameElement): (() => void) => {
  const onMessage = (event: MessageEvent<Partial<SaveMessage> | null>) => {
    const { type, name, bytes } = event.data ?? {};
    if (
      event.source !== host.contentWindow ||
      type !== "filmcraft:save" ||
      !name ||
      !bytes ||
      INTERNAL_FILES.test(name)
    ) {
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([bytes]));
    link.download = name;
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(link.href);
    });
  };
  window.addEventListener("message", onMessage);
  return () => {
    window.removeEventListener("message", onMessage);
  };
};

export const createEditor = async (host: HTMLIFrameElement): Promise<Editor> => {
  const { win, api } = await waitForWindow(host);
  const engine = new Engine(api);
  const steps: number[] = [];
  let queue = Promise.resolve();

  const exclusive = async <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task);
    queue = result.then(
      () => {},
      () => {},
    );
    return await result;
  };

  const tidy = async (): Promise<void> => {
    for (;;) {
      const started = painted(host);
      const failure = await tidyWorkspace(engine, host.clientWidth).then(
        () => null,
        (error: Error) => error,
      );
      if (failure === null) {
        return;
      }
      if (!failure.message.includes("did not answer") || (started && painted(host))) {
        throw failure;
      }
      await shown(host);
    }
  };

  const undoSteps = async (count: number): Promise<void> => {
    for (let i = 0; i < count; i++) {
      await engine.call("edit.undo", {});
    }
  };

  const undoLast = async (): Promise<TimelineState> => {
    await undoSteps(steps.pop() ?? 1);
    return await engine.state();
  };

  const runTool = async (name: string, args: JsonObject): Promise<ToolResult> => {
    const parsed = parseCall(name, args);
    if (!parsed.ok) {
      return parsed;
    }
    const { call } = parsed;
    if (call.tool === "undo") {
      return { ok: true, result: await undoLast() };
    }
    const before = await engine.undoDepth();
    const failure = await runCall(engine, call).then(
      () => null,
      (error: Error) => error,
    );
    if (failure) {
      await undoSteps((await engine.undoDepth()) - before);
      return { ok: false, error: failure.message };
    }
    const made = (await engine.undoDepth()) - before;
    if (made > 0) {
      steps.push(made);
    }
    return { ok: true, result: await engine.state() };
  };

  await exclusive(tidy);
  new ResizeObserver(() => void exclusive(tidy)).observe(host);

  return {
    tools: toolSpecs,

    load: async (clip: Clip) =>
      await exclusive(async () => {
        const file = new win.File([clip.blob], `${clip.id}.${extensionOf(clip.blob.type)}`, {
          type: clip.blob.type,
        });
        const imported = await api.importFiles([file]);
        const item = imported.items[0];
        if (item === undefined) {
          throw new Error(`FilmCraft could not import the clip: ${imported.errors.join("; ")}`);
        }
        await engine.call("file.newSequence", { fromItem: item });
        steps.length = 0;
        return await engine.state();
      }),

    loadStory: async (story) =>
      await exclusive(async () => {
        await buildStory(engine, win, story);
        steps.length = 0;
        return await engine.state();
      }),

    inspect: async () => await exclusive(async () => await engine.state()),

    run: async (name, args) =>
      await exclusive(
        async () =>
          await runTool(name, args).catch(
            (error: Error): ToolResult => ({
              ok: false,
              error: error.message,
            }),
          ),
      ),

    frame: async (seconds) => await exclusive(async () => await frame(engine, seconds)),

    exportMp4: async (range, onProgress) =>
      await exclusive(async () => await exportMp4(engine, range, onProgress)),

    snapshot: async () =>
      await exclusive(async () => {
        await engine.call("file.saveCopy", { path: SNAPSHOT_PATH });
        return Uint8Array.from(await api.readFile(SNAPSHOT_PATH));
      }),

    restore: async (project) =>
      await exclusive(async () => {
        await api.openProject(new win.File([Uint8Array.from(project)], "snapshot.fcproj"));
        await tidy();
        steps.length = 0;
        return await engine.state();
      }),

    undo: async () => await exclusive(undoLast),
  };
};
