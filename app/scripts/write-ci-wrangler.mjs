// Astro reads wrangler.toml while it builds, then writes dist/server/wrangler.json
// with the Worker script. Wrangler itself prefers wrangler.json, so this runs
// after the build and gives `wrangler deploy` and `wrangler preview` that file
// with paths relative to the app folder. prebuild deletes it so the next build
// still starts from wrangler.toml.
import { readFileSync, writeFileSync } from "node:fs";

const built = JSON.parse(readFileSync(new URL("../dist/server/wrangler.json", import.meta.url), "utf8"));
built.main = "./dist/server/entry.mjs";
built.assets = { directory: "./dist/client", binding: "ASSETS" };
built.no_bundle = true;
for (const db of built.d1_databases ?? []) db.migrations_dir = "./migrations";
delete built.configPath;
delete built.userConfigPath;
writeFileSync(new URL("../wrangler.json", import.meta.url), JSON.stringify(built, null, 2) + "\n");
