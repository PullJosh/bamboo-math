import { svelte } from "@sveltejs/vite-plugin-svelte";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

/**
 * Headless Chromium on Linux starts with neither OpenGL nor Vulkan, and so
 * with nothing to hold a WebGPU canvas's picture in: the first one shown loses
 * the device. These give it Vulkan, also in software.
 */
const onLinux =
  process.platform === "linux"
    ? [
        "--use-angle=swiftshader",
        "--enable-features=Vulkan",
        "--use-vulkan=swiftshader",
      ]
    : [];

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
          // CI has no one's cursor to move, so there the real lock is tested.
          setupFiles: process.env.CI ? [] : ["test/pointer-lock.ts"],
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
                  ...onLinux,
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
