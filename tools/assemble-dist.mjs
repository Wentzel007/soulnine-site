// Copies the quiz (and its `_headers` file) into ./dist.
// Policy pages at /terms/, /refunds/ and /privacy/ are copied with the quiz.
// The press kit build runs after this and writes ./dist/press.
// The support page build then writes ./dist/support.
import { copyFile, cp, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

const files = ["index.html", "site.config.js", "_headers", "404.html"];
for (const name of files) {
  const from = new URL(name, root);
  if (!existsSync(from)) throw new Error(`assemble-dist: missing ${name}`);
  await copyFile(from, new URL(name, dist));
}

for (const dir of ["css", "js", "assets", "type", "og", "terms", "refunds", "privacy"]) {
  const from = new URL(`${dir}/`, root);
  if (!existsSync(from)) throw new Error(`assemble-dist: missing ${dir}/`);
  await cp(from, new URL(`${dir}/`, dist), { recursive: true });
}

console.log("copied quiz into dist/ (_headers included)");
