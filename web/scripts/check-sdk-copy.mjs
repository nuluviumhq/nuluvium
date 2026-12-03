// Stops a build when web/node_modules/@nuluvium/sdk is an old copy of ../sdk.
// The SDK is installed as a copy (.npmrc install-links), so changes in ../sdk reach the web app only
// after `npm run sdk:sync`. A stale copy once shipped mainnet with deployBlock 0 (every balance read
// scanned the whole chain) and without the USDG permit fix.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const sourceRoot = fileURLToPath(new URL("../../sdk/src/", import.meta.url));
const copyRoot = fileURLToPath(new URL("../node_modules/@nuluvium/sdk/src/", import.meta.url));

if (!existsSync(sourceRoot)) {
  console.log("check-sdk-copy: ../sdk not found, skipped");
  process.exit(0);
}

/** Every file under a folder, as paths relative to it. */
function filesIn(root) {
  const found = [];
  const walk = (folder) => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path);
      else found.push(relative(root, path));
    }
  };
  if (existsSync(root)) walk(root);
  return found.sort();
}

// Line endings differ between a git checkout and an npm copy; compare the text without them.
const read = (root, file) => readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");

const sourceFiles = filesIn(sourceRoot);
const copyFiles = new Set(filesIn(copyRoot));
const stale = sourceFiles.filter((file) => !copyFiles.has(file) || read(sourceRoot, file) !== read(copyRoot, file));

if (stale.length > 0) {
  console.error(`check-sdk-copy: the installed @nuluvium/sdk differs from ../sdk in ${stale.join(", ")}.`);
  console.error("Run `npm run sdk:sync` in web/ and build again.");
  process.exit(1);
}
console.log("check-sdk-copy: @nuluvium/sdk matches ../sdk");
