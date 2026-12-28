// @ts-check
import node from "@astrojs/node";
import svelte from "@astrojs/svelte";
import vercel from "@astrojs/vercel";
import { defineConfig } from "astro/config";

// The page is static, but images by address (`src/pages/v1`) are drawn when
// they're asked for. Vercel sets VERCEL when it builds; anywhere else, the
// build is a Node server.
const adapter = process.env.VERCEL
  ? vercel({ maxDuration: 10 })
  : node({ mode: "standalone" });

// https://astro.build/config
export default defineConfig({
  integrations: [svelte()],
  adapter,
  server: { port: 5176 },
  vite: {
    // Fail instead of drifting to another port, so each app keeps its own.
    server: { strictPort: true },
    preview: { strictPort: true },
    // A native addon, which can't be bundled.
    ssr: { external: ["@resvg/resvg-js"] },
  },
});
