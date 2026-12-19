import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// The component's tests run in real browsers, as the core's DOM tests do.
export default defineConfig({
  // Bundled before the tests start, rather than when a test first imports
  // it, which reloads the page under the tests that are running.
  optimizeDeps: { include: ["react-dom/server"] },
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
