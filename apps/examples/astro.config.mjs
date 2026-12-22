// @ts-check
import react from "@astrojs/react";
import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";

// https://astro.build/config
export default defineConfig({
  integrations: [react(), svelte()],
  server: {
    port: 5175,
    host: true, // Allow dev access via Tailscale
  },
  vite: {
    // Fail instead of drifting to another port, so each app keeps its own.
    server: { strictPort: true },
    preview: { strictPort: true },
  },
});
