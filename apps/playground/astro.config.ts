import react from "@astrojs/react";
import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [svelte(), react()],
  server: { port: 5174 },
  // The input's Examples tab has a page per framework; Svelte is the default.
  redirects: { "/input/examples": "/input/examples/svelte" },
});
