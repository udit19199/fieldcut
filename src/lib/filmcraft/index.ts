import type { Clip, Editor, TimelineState, ToolResult } from "../contract";
import { Engine, errorText, sleep } from "./engine";
import { exportMp4, frame } from "./media";
import { handlers, toolSpecs } from "./tools";
import type { Args, FilmcraftApi, FilmcraftWindow } from "./types";
import { tidyWorkspace } from "./workspace";

const STARTUP_TIMEOUT_MS = 180000;
const SNAPSHOT_PATH = "/snapshots/snapshot.fcproj";

type FrameWindow = FilmcraftWindow & typeof globalThis;

const waitForWindow = async (host: HTMLIFrameElement): Promise<FrameWindow> => {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  for (;;) {
    const win = host.contentWindow as FrameWindow | null;
    if (win?.filmcraft !== undefined && win.filmcraftLoad?.readyMs !== undefined) return win;
    if (Date.now() > deadline) throw new Error("FilmCraft did not start inside the iframe");
    await sleep(100);
  }
};

const extensionOf = (type: string): string =>
  type.includes("webm") ? "webm" : type.includes("quicktime") ? "mov" : "mp4";

export const createEditor = async (host: HTMLIFrameElement): Promise<Editor> => {
  const win = await waitForWindow(host);
  const api = win.filmcraft as FilmcraftApi;
  const engine = new Engine(api);
  const steps: number[] = [];
  let queue: Promise<unknown> = Promise.resolve();

  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task);
    queue = result.catch(() => undefined);
    return result;
  };

  const tidy = (): Promise<void> => tidyWorkspace(engine, host.clientWidth);

  const undoSteps = async (count: number): Promise<void> => {
    for (let i = 0; i < count; i++) await engine.call("edit.undo");
  };

  const undoLast = async (): Promise<TimelineState> => {
    await undoSteps(steps.pop() ?? 1);
    return engine.state();
  };

  const runTool = async (name: string, args: Args): Promise<ToolResult> => {
    if (name === "undo") return { ok: true, result: await undoLast() };
    const handler = handlers[name];
    if (handler === undefined) {
      return {
        ok: false,
        error: `unknown tool "${name}"; the tools are: ${Object.keys(handlers).join(", ")}, undo`,
      };
    }
    const before = await engine.undoDepth();
    try {
      await handler(engine, args);
    } catch (err) {
      await undoSteps((await engine.undoDepth()) - before);
      return { ok: false, error: errorText(err) };
    }
    const made = (await engine.undoDepth()) - before;
    if (made > 0) steps.push(made);
    return { ok: true, result: await engine.state() };
  };

  await exclusive(tidy);
  new ResizeObserver(() => void exclusive(tidy)).observe(host);

  return {
    tools: toolSpecs,

    load: (clip: Clip) =>
      exclusive(async () => {
        const file = new win.File([clip.blob], `${clip.id}.${extensionOf(clip.blob.type)}`, {
          type: clip.blob.type,
        });
        const imported = await api.importFiles([file]);
        const item = imported.items[0];
        if (item === undefined) {
          throw new Error(`FilmCraft could not import the clip: ${JSON.stringify(imported.errors)}`);
        }
        await engine.call("file.newSequence", { fromItem: item });
        steps.length = 0;
        return engine.state();
      }),

    inspect: () => exclusive(() => engine.state()),

    run: (name, args) =>
      exclusive(async () => {
        try {
          return await runTool(name, args);
        } catch (err) {
          return { ok: false, error: errorText(err) };
        }
      }),

    frame: (seconds) => exclusive(() => frame(engine, seconds)),

    exportMp4: (range, onProgress) => exclusive(() => exportMp4(engine, range, onProgress)),

    snapshot: () =>
      exclusive(async () => {
        await engine.call("file.saveCopy", { path: SNAPSHOT_PATH });
        return Uint8Array.from(await api.readFile(SNAPSHOT_PATH));
      }),

    restore: (project) =>
      exclusive(async () => {
        await api.openProject(new win.File([Uint8Array.from(project)], "snapshot.fcproj"));
        await tidy();
        steps.length = 0;
        return engine.state();
      }),

    undo: () => exclusive(undoLast),
  };
};
