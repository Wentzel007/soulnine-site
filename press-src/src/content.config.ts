import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// Each Markdown file in src/content/sections is one block of text on the press page.
// "order" sets where it appears. Edit the Markdown, not the page code.
const sections = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/sections" }),
  schema: z.object({
    title: z.string(),
    order: z.number(),
  }),
});

export const collections = { sections };
