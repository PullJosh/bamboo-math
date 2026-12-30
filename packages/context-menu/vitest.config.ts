import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// The tests run in real browsers, as the input's DOM tests do: focus, popovers
// and the clipboard differ between engines.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [
        {
          browser: "chromium",
          provider: playwright({
            contextOptions: {
              permissions: ["clipboard-read", "clipboard-write"],
            },
          }),
        },
        { browser: "firefox" },
        { browser: "webkit" },
      ],
    },
  },
});
