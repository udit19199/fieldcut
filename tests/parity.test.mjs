import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url));

await build({
  stdin: {
    contents: [
      'export { PARITY } from "./src/lib/parity";',
      'export { ACCOUNT_TOOLS, EDITOR_TOOLS, EDIT_PREFIX } from "./src/lib/mcp-tools";',
      'export { MODELS } from "./src/lib/models";',
      'export { CAMERA_PRESETS } from "./src/lib/presets";',
    ].join("\n"),
    resolveDir: root,
    loader: "ts",
  },
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: `${root}tests/.out/parity.js`,
  alias: { "@": `${root}src` },
  logLevel: "silent",
});

const { PARITY, ACCOUNT_TOOLS, EDITOR_TOOLS, EDIT_PREFIX, MODELS, CAMERA_PRESETS } = await import(
  pathToFileURL(`${root}tests/.out/parity.js`).href
);
const tools = new Map(ACCOUNT_TOOLS.map((tool) => [tool.name, tool]));

const files = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });

const covered = (id) => {
  const target = PARITY[id];
  assert.ok(target, `${id} has no MCP tool and no exemption in src/lib/parity.ts`);
  assert.ok(
    target.startsWith("exempt: ") || tools.has(target),
    `${id} maps to ${target}, which /mcp does not serve`,
  );
};

test("parity: every data-action control in the site has a tool or a written exemption", () => {
  const ids = files(join(root, "src")).flatMap((file) =>
    file.endsWith(".tsx")
      ? [...readFileSync(file, "utf-8").matchAll(/data-action="([^"]+)"/g)].map((match) => match[1])
      : [],
  );
  assert.ok(ids.length >= 20);
  for (const id of new Set(ids)) {
    covered(id);
  }
});

test("parity: every API route and editor command has a tool or a written exemption", () => {
  const routes = files(join(root, "src/app/api"))
    .filter((file) => file.endsWith("route.ts"))
    .map((file) => `api:/${relative(join(root, "src/app"), file).replace(/\/route\.ts$/, "")}`);
  for (const route of routes) {
    covered(route);
  }
  const commands = [
    ...readFileSync(join(root, "src/components/shell/commands.ts"), "utf-8").matchAll(/id: "([^"]+)"/g),
  ];
  for (const [, id] of commands) {
    covered(`command:${id}`);
  }
  for (const id of Object.keys(PARITY)) {
    covered(id);
  }
});

test("parity: every editor tool, model and generation option is reachable over /mcp", () => {
  assert.ok(tools.has("sequence_inspect") && tools.has("undo"));
  for (const spec of EDITOR_TOOLS) {
    assert.ok(tools.has(EDIT_PREFIX + spec.name), `editor tool ${spec.name} has no MCP tool`);
  }
  const schema = tools.get("generate_media").inputSchema.properties;
  for (const model of MODELS) {
    assert.ok(schema.model.enum.includes(model.id), `model ${model.id}`);
    for (const aspect of model.aspects) {
      assert.ok(schema.aspect.enum.includes(aspect), `${model.id} aspect ${aspect}`);
    }
    for (const resolution of model.resolutions) {
      assert.ok(schema.resolution.enum.includes(resolution), `${model.id} resolution ${resolution}`);
    }
    for (const seconds of model.durations) {
      assert.ok(
        seconds >= schema.duration_s.minimum && seconds <= schema.duration_s.maximum,
        `${model.id} ${seconds}s`,
      );
    }
  }
  assert.deepEqual(
    schema.camera.enum,
    CAMERA_PRESETS.map((preset) => preset.id),
  );
  assert.ok(schema.start_image && schema.variations);
});
