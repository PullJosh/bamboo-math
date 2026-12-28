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

/**
 * The page's tests, in groups that each get a browser of their own: files that
 * share a browser share the one process that draws for it, and wait for it.
 */
const pages = {
  // Flying slows down when frames are slow, so no other file shares its browser.
  "page: speed": ["test/camera-speed.test.ts"],
  "page: graphed": ["test/graphed.test.ts"],
  "page: camera": ["test/camera.test.ts", "test/graphed-regions.test.ts"],
  // Every other file, so that a new one is never left out.
  "page: rest": ["test/**/*.test.ts"],
};
const grouped = Object.values(pages).slice(0, -1).flat();

// The scene's math and what rows mean are tested in Node, and the shaders and
// the page in a browser.
export default defineConfig({
  test: {
    projects: [
      {
        test: { name: "headless", include: ["src/**/*.test.ts"] },
      },
      ...Object.entries(pages).map(([name, include], i) => ({
        plugins: [svelte()],
        test: {
          name,
          include,
          exclude: name === "page: rest" ? grouped : [],
          // CI has too few cores to draw for them all at once.
          sequence: { groupOrder: process.env.CI ? i : 0 },
          // CI has no one's cursor to move, so there the real lock is tested.
          setupFiles: process.env.CI ? [] : ["test/pointer-lock.ts"],
          // Drawing without a graphics card is slow, more so in CI.
          testTimeout: 60_000,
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
                  // Linux smooths text with colored edges, which look like a
                  // graph to tests that count colored pixels.
                  "--disable-lcd-text",
                  ...onLinux,
                ],
              },
            }),
            // Only Chromium has WebGPU everywhere the tests run.
            instances: [{ browser: "chromium" as const }],
          },
        },
      })),
    ],
  },
});
