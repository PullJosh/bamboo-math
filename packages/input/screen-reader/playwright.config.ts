import { fileURLToPath } from "node:url";
import { devices } from "@playwright/test";
import { withGuidepup } from "@guidepup/playwright";

// The screen reader suite (see README.md). Guidepup runs one headed browser
// at a time, since there's only one screen reader to drive.

const port = 4179;

export default withGuidepup({
  testDir: ".",
  testMatch: "*.spec.ts",
  globalSetup: "./spoken-log.ts",
  // The NVDA job stops at 10 minutes (#79) and gives this step 6 after setup;
  // VoiceOver, about three times slower, gets 14 and 11. Stopping first
  // leaves the spoken log written for the upload.
  globalTimeout: process.env.NVDA_DIAG // [DEBUG-nvda7]
    ? 0
    : (process.platform === "darwin" ? 10 : 5) * 60 * 1000,
  timeout: 90 * 1000,
  retries: process.env.CI ? 1 : 0,
  reportSlowTests: null,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    ...devices["Desktop Chrome"],
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: {
    // Vite serves the page and the package's TypeScript straight from source.
    command: `pnpm exec vite screen-reader --port ${port} --strictPort`,
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
  },
});
