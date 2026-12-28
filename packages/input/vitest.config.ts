import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Two projects: the headless tests run in Node, and the tests of
// `@bamboo-math/input/dom` run in real browsers, since focus, the
// clipboard and layout differ between engines.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "headless",
          // The screen reader suite's own helpers are tested here too. The
          // suite itself (`*.spec.ts`) runs only through Playwright Test.
          include: ["src/**/*.test.ts", "screen-reader/**/*.test.ts"],
          exclude: ["src/dom/**"],
        },
      },
      {
        test: {
          name: "dom",
          include: ["src/dom/**/*.test.ts"],
          setupFiles: ["./vitest.dom-setup.ts"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            commands: {
              // Emulates the contrast media queries (`forced-colors`,
              // `prefers-contrast`), so the tests can check the input's
              // contrast-mode styles. Null leaves a query as it was.
              emulateContrast: (
                { page },
                media: {
                  forcedColors?: "active" | "none" | null;
                  contrast?: "more" | "no-preference" | null;
                },
              ) => page.emulateMedia(media),
              // Sends text with no key presses, as dictation, a phone's
              // keyboard or an emoji picker does: only `beforeinput` and
              // `input` events.
              insertText: ({ page }, text: string) =>
                page.keyboard.insertText(text),
              // Waits for the frame commands go to, found by name as Vitest
              // finds it, to be the one at `url`.
              waitForFrame: async ({ page }, url: string) => {
                const deadline = Date.now() + 10_000;
                while (page.frame("vitest-iframe")?.url() !== url) {
                  if (Date.now() > deadline) {
                    throw new Error(`Playwright never found the frame ${url}`);
                  }
                  await new Promise((resolve) => setTimeout(resolve, 5));
                }
              },
            },
            instances: [
              { browser: "chromium" },
              // Headless Firefox has its own clipboard that drops custom
              // types, so CI sets BROWSER_HEADED and runs Firefox in a window
              // on a virtual display. Only Firefox does, since browsers in
              // windows share the system clipboard.
              { browser: "firefox", headless: !process.env.BROWSER_HEADED },
              { browser: "webkit" },
            ],
          },
        },
      },
    ],
  },
});
