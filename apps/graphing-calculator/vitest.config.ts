import { svelte } from "@sveltejs/vite-plugin-svelte";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Two projects: the scene's math and what rows mean are tested in Node, and
// the shaders and the page in a browser.
export default defineConfig({
  test: {
    projects: [
      {
        test: { name: "headless", include: ["src/**/*.test.ts"] },
      },
      {
        plugins: [svelte()],
        test: {
          name: "page",
          include: ["test/**/*.test.ts"],
          // Drawing without a graphics card is slow, more so in CI.
          testTimeout: 30_000,
          browser: {
            enabled: true,
            headless: true,
            viewport: { width: 1000, height: 700 },
            provider: playwright({
              launchOptions: {
                // The whole browser, since the headless shell has no WebGPU.
                channel: "chromium",
                // WebGPU in software, so it's the same with no graphics card.
                args: [
                  "--enable-unsafe-webgpu",
                  "--use-webgpu-adapter=swiftshader",
                ],
              },
            }),
            // Only Chromium has WebGPU everywhere the tests run.
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
});
