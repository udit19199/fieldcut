import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const json = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf-8"));
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MCP_URL = "https://fieldcut.uditagarwal.me/mcp";

describe("Claude Code plugin", () => {
  const market = json(".claude-plugin/marketplace.json");
  const [entry] = market.plugins;
  const dir = path.join(root, entry.source);

  it("lists the plugin in a valid marketplace", () => {
    assert.match(market.name, /^[A-Za-z0-9][A-Za-z0-9._-]*$/);
    assert.ok(!market.name.includes(".."));
    assert.ok(market.owner.name);
    assert.equal(market.plugins.length, 1);
    assert.match(entry.source, /^\.\/(?!.*\.\.)/);
    assert.equal(entry.name, "fieldcut");
  });

  it("ships a manifest and the Fieldcut MCP server over HTTP", () => {
    const manifest = json(path.join(entry.source, ".claude-plugin/plugin.json"));
    assert.equal(manifest.name, entry.name);
    assert.match(manifest.name, KEBAB);
    assert.deepEqual(json(path.join(entry.source, ".mcp.json")), {
      mcpServers: { fieldcut: { type: "http", url: MCP_URL } },
    });
    assert.ok(fs.readFileSync(path.join(root, "docs/agents.md"), "utf-8").includes(MCP_URL));
  });

  it("ships skills whose frontmatter loads in Claude Code and Codex", () => {
    const skills = fs.readdirSync(path.join(dir, "skills"));
    assert.deepEqual(skills, ["fieldcut-director"]);
    for (const name of skills) {
      const text = fs.readFileSync(path.join(dir, "skills", name, "SKILL.md"), "utf-8");
      const match = text.match(/^---\n([\s\S]+?)\n---\n/);
      assert.ok(match, name);
      const [, head] = match;
      const fields = Object.fromEntries(head.split("\n").map((line) => line.split(/: (.*)/s).slice(0, 2)));
      assert.deepEqual(Object.keys(fields), ["name", "description"]);
      assert.equal(fields.name, name);
      assert.match(name, KEBAB);
      assert.ok(name.length <= 64);
      assert.ok(fields.description.length > 0 && fields.description.length <= 1024);
      assert.ok(!/[<>]/.test(fields.description));
    }
  });
});
