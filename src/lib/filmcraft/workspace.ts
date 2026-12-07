import type { Engine } from "./engine";
import type { DockNode } from "./types";

const KEPT_PANELS = new Set(["Program", "Timeline"]);
const NARROW_FRAME_PX = 1150;

export const frameChrome = (frameWidth: number): { top: number; bottom: number } =>
  frameWidth < NARROW_FRAME_PX ? { top: 29, bottom: 16 } : { top: 39, bottom: 22 };

const groupsIn = (node: DockNode): string[][] =>
  "Tabs" in node ? [node.Tabs.panels] : [...groupsIn(node.Split.first), ...groupsIn(node.Split.second)];

const tidy = async (engine: Engine, frameWidth: number): Promise<void> => {
  const scale = frameWidth < NARROW_FRAME_PX ? "75" : "auto";
  if ((await engine.call("prefs.get", { key: "appearance.uiScale" })) !== scale) {
    await engine.call("prefs.set", { key: "appearance.uiScale", value: scale });
  }
  const { layout } = await engine.ask("ui.docking", {});
  const groups = [...groupsIn(layout.root), ...layout.floating.map((f) => f.panels)];
  for (const panels of groups) {
    const extra = panels.filter((p) => !KEPT_PANELS.has(p));
    const [first] = extra;
    if (first !== undefined && extra.length === panels.length) {
      await engine.call("window.dockAction", { action: { CloseGroup: { panel: first } } });
    } else {
      for (const panel of extra) {
        await engine.ask("ui.panel.close", { panel });
      }
    }
  }
};

const turns = new WeakMap<Engine["api"], Promise<void>>();

export const tidyWorkspace = async (engine: Engine, frameWidth: number): Promise<void> => {
  const turn = (turns.get(engine.api) ?? Promise.resolve()).then(async () => await tidy(engine, frameWidth));
  turns.set(
    engine.api,
    turn.catch(() => {}),
  );
  return await turn;
};
