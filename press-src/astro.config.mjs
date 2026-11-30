import { defineConfig } from "astro/config";

// The page is served at https://soulnine.app/press/ .
// The root `npm run build` copies the quiz into ../dist, then this build
// writes the press kit to ../dist/press so one Worker can serve both.
export default defineConfig({
  site: "https://soulnine.app",
  base: "/press",
  trailingSlash: "always",
  outDir: "../dist/press",
  build: { format: "directory" },
});
