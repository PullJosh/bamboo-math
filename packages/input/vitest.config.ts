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
            // CI sets BROWSER_HEADED and runs the tests under a virtual display,
            // since headless Firefox has its own clipboard that drops custom types.
            headless: !process.env.BROWSER_HEADED,
            provider: playwright(),
            instances: [
              { browser: "chromium" },
              { browser: "firefox" },
              { browser: "webkit" },
            ],
          },
        },
      },
    ],
  },
});
