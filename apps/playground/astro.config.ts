import react from "@astrojs/react";
import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [svelte(), react()],
  server: {
    port: 5174,
    host: true, // Allow dev access via Tailscale
  },
  vite: {
    // Fail instead of drifting to another port, so each app keeps its own.
    server: { strictPort: true },
  },
  redirects: {
    "/type/examples": "/type/examples/svelte",
    "/type/minimal": "/type/minimal/vanilla",
  },
});
