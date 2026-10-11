import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// The component's tests run in real browsers, as the core's DOM tests do.
export default defineConfig({
  test: {
    include: ["test/**/*.test.tsx"],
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
});
