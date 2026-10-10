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
              { browser: "firefox" },
              { browser: "webkit" },
            ],
          },
        },
      },
    ],
  },
});
