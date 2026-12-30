import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PINNED_PACKAGE, VERSION } from "../src/version.ts";

const repo = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, repo), "utf8");

test("the version is the same everywhere it is written", () => {
  assert.equal(JSON.parse(read("mcp/package.json")).version, VERSION);
  const registry = JSON.parse(read("mcp/server.json"));
  assert.equal(registry.version, VERSION);
  assert.equal(registry.packages[0].version, VERSION);
  assert.equal(JSON.parse(read("plugins/nuluvium/plugin.json")).version, VERSION);
});

test("every command and config in the plugin is pinned to this version", () => {
  for (const path of [".mcp.json", "mcp.json", "README.md", "skills/nuluvium/SKILL.md"]) {
    const uses = read(`plugins/nuluvium/${path}`).match(/(?:-y"?,? "?)@nuluvium\/mcp[^\s"`]*/g) ?? [];
    assert.ok(uses.length > 0, `${path} should name the package`);
    for (const use of uses) assert.ok(use.endsWith(PINNED_PACKAGE), `${path}: ${use}`);
  }
});

test("commands printed by the server name a version", () => {
  for (const path of ["cli.ts", "serve.ts", "setup.ts"]) {
    const code = read(`mcp/src/${path}`).replace(/^\s*(\/\/|\/?\*).*$/gm, "");
    assert.doesNotMatch(code, /@nuluvium\/mcp/, `${path} should use PINNED_PACKAGE`);
  }
});
