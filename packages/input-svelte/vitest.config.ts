import { svelte } from "@sveltejs/vite-plugin-svelte";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// The component's tests run in real browsers, as the core's DOM tests do.
export default defineConfig({
  plugins: [svelte()],
  test: {
    include: ["test/**/*.test.ts"],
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
});
