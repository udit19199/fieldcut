import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { before, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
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
});
