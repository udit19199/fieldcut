import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { before, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "tests", ".out");

let createVersions;

before(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  await build({
    entryPoints: [path.join(root, "src/lib/versions.ts")],
    bundle: true,
    format: "esm",
    target: "es2022",
    outfile: path.join(outDir, "versions.mjs"),
    logLevel: "silent",
  });
  ({ createVersions } = await import(pathToFileURL(path.join(outDir, "versions.mjs")).href));
});

describe("version lineage", () => {
  it("starts empty and roots the first node without a parent", () => {
    const versions = createVersions();
    assert.equal(versions.head(), null);
    assert.deepEqual(versions.nodes(), []);
    const first = versions.add("load", "clip-a.mp4");
    assert.equal(first.parent, null);
    assert.equal(first.kind, "load");
    assert.deepEqual(first.edits, []);
    assert.equal(versions.head().id, first.id);
  });

  it("chains each new node under the previous head", () => {
    const versions = createVersions();
    const load = versions.add("load", "clip-a.mp4");
    const edit = versions.add("edit", "make it punchy", [
      { tool: "trim_clip", args: { clip: 3, source_in_s: 1.2 }, instruction: "make it punchy", at: 1 },
    ]);
    const regen = versions.add("load", "regen-1.mp4");
    assert.equal(edit.parent, load.id);
    assert.equal(regen.parent, edit.id);
    assert.deepEqual(
      versions.nodes().map((node) => node.id),
      [load.id, edit.id, regen.id],
    );
    assert.equal(versions.head().id, regen.id);
  });

  it("keeps the edit log on the version the edits produced", () => {
    const versions = createVersions();
    versions.add("load", "clip-a.mp4");
    const entries = [
      { tool: "grade", args: { exposure: 1.5 }, instruction: "brighter", at: 10 },
      { tool: "add_text", args: { text: "SALE", start_s: 0, end_s: 2 }, instruction: "brighter", at: 11 },
    ];
    const edit = versions.add("edit", "brighter", entries);
    assert.deepEqual(edit.edits, entries);
    assert.equal(versions.nodes()[0].edits.length, 0);
    assert.equal(versions.nodes()[1].edits.length, 2);
  });

  it("gives every node a unique id and a timestamp", () => {
    const versions = createVersions();
    const a = versions.add("load", "one");
    const b = versions.add("variant", "Opening A");
    assert.notEqual(a.id, b.id);
    assert.ok(a.at > 0 && b.at >= a.at);
    assert.equal(b.kind, "variant");
  });
});
