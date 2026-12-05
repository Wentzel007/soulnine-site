import { defineConfig } from "astro/config";

// Player support is served at https://soulnine.app/support/ .
// This is a second build of the press-kit project so /support is not prefixed
// with the press base path. It writes ../dist/support after the quiz is in ../dist.
// The page layout passes noindex={false}; it does not use src/config.js.
export default defineConfig({
  site: "https://soulnine.app",
  base: "/support",
  trailingSlash: "always",
  srcDir: "./support",
  publicDir: "./support/public",
  outDir: "../dist/support",
  cacheDir: "./node_modules/.astro-support",
  build: { format: "directory" },
  server: { port: 4322 },
});
