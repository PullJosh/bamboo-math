import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Two projects: the headless tests run in Node, and the tests of
// `@math-libraries/input/dom` run in real browsers, since focus, the
// clipboard and layout differ between engines.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "headless",
          include: ["src/**/*.test.ts"],
          exclude: ["src/dom/**"],
        },
      },
      {
        test: {
          name: "dom",
          include: ["src/dom/**/*.test.ts"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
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
