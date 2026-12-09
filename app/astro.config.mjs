import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

// Separate Cloudflare project from the public quiz Worker.
// Sessions are our own rows in D1, so Astro's KV session driver stays off.
export default defineConfig({
  output: "server",
  devToolbar: { enabled: false },
  session: false,
  adapter: cloudflare({
    imageService: "passthrough",
  }),
  vite: {
    ssr: {
      external: ["node:sqlite"],
    },
  },
});
