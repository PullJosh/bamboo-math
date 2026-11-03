// @ts-check
import { defineConfig } from "astro/config";

// https://astro.build/config
export default defineConfig({
  server: {
    port: 5174,
    host: true, // Allow dev access via Tailscale
  },
});
