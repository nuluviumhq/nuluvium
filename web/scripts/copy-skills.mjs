// Serves the Nuluvium agent skill at /.well-known/skills/ (the Agent Skills well-known layout that
// Hermes Agent and the skills CLI read): index.json plus <name>/SKILL.md. The source of truth is
// ../plugins/nuluvium/skills/, the same files the Claude Code plugin ships. Runs before dev and build;
// the output folder is not in git.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(web, "..", "plugins", "nuluvium", "skills");
const out = join(web, "public", ".well-known", "skills");
if (!existsSync(source)) throw new Error(`Skills not found at ${source}`);

/** Reads `name` and `description` from the SKILL.md frontmatter (single-line values only). */
function frontmatter(text) {
  const block = text.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n/);
  if (!block) throw new Error("SKILL.md has no frontmatter");
  const field = (key) => block[1].match(new RegExp(`^${key}:\\s*(.+)$`, "m"))?.[1].trim();
  return { name: field("name"), description: field("description") };
}

rmSync(out, { recursive: true, force: true });
const skills = [];
for (const entry of readdirSync(source, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const file = join(source, entry.name, "SKILL.md");
  if (!existsSync(file)) continue;
  const { name, description } = frontmatter(readFileSync(file, "utf8"));
  if (name !== entry.name || !description) throw new Error(`${file}: name must match the folder and description is required`);
  mkdirSync(join(out, name), { recursive: true });
  copyFileSync(file, join(out, name, "SKILL.md"));
  skills.push({ name, description, files: ["SKILL.md"] });
}
writeFileSync(join(out, "index.json"), `${JSON.stringify({ skills }, null, 2)}\n`);
console.log(`Agent skills copied to public/.well-known/skills (${skills.map((s) => s.name).join(", ")})`);
