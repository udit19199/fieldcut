import type { JsonObject } from "./contract";

export type VersionKind = "load" | "variant" | "edit";

export type EditEntry = {
  tool: string;
  args: JsonObject;
  instruction: string;
  at: number;
};

export type VersionNode = {
  id: string;
  parent: string | null;
  kind: VersionKind;
  label: string;
  at: number;
  edits: EditEntry[];
};

export type Versions = {
  head(): VersionNode | null;
  nodes(): VersionNode[];
  add(kind: VersionKind, label: string, edits?: EditEntry[]): VersionNode;
};

export function createVersions(): Versions {
  const all: VersionNode[] = [];
  return {
    head: () => all.at(-1) ?? null,
    nodes: () => [...all],
    add(kind, label, edits = []) {
      const node: VersionNode = {
        id: crypto.randomUUID(),
        parent: all.at(-1)?.id ?? null,
        kind,
        label,
        at: Date.now(),
        edits,
      };
      all.push(node);
      return node;
    },
  };
}
