import react from "@astrojs/react";
import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";

export default defineConfig({
  integrations: [svelte(), react()],
  server: {
    port: 5174,
    host: true, // Allow dev access via Tailscale
  },
  redirects: {
    "/input/examples": "/input/examples/svelte",
    "/input/minimal": "/input/minimal/vanilla",
  },
});
