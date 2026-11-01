// The suite's Playwright test, with a `screenReader` to drive: Guidepup's
// `screenReaderTest`, except that NVDA runs for the whole worker instead of
// restarting for every test.
//
// NVDA loads its helper into the browser it reads, and quitting it left Chrome
// crashing (exit code 0x80000003) on its next window, which failed the next
// test as it opened its page: about 1 test in 30 in CI (#136). Started once
// per worker, NVDA quits only after the worker's browser has closed.
// VoiceOver hasn't shown this, so it still restarts for every test.

import {
  nvda,
  screenReader,
  voiceOver,
  type StartOptions,
} from "@guidepup/guidepup";
import type { ScreenReaderPlaywright } from "@guidepup/playwright";
import { navigateNVDAtoWebContent } from "@guidepup/playwright/lib/navigateNVDAtoWebContent.js";
import { navigateVoiceOverToWebContent } from "@guidepup/playwright/lib/navigateVoiceOverToWebContent.js";
import { test as base } from "@playwright/test";

type ScreenReaderStartOptions = Pick<StartOptions, "capture" | "settings">;

/** How Guidepup finds Chromium: NVDA by its window title, VoiceOver by app. */
const chromiumWindowName = "Google Chrome For Testing";
const chromiumApplicationId = "com.google.chrome.for.testing";

export const test = base.extend<
  { screenReader: ScreenReaderPlaywright },
  { screenReaderStartOptions: ScreenReaderStartOptions; nvdaWorker: void }
>({
  screenReaderStartOptions: [
    { capture: "initial" },
    { scope: "worker", option: true },
  ],

  // Automatic, so it's set up before the worker's browser and torn down
  // after it. A failed stop is ignored, as in Guidepup's own fixture.
  nvdaWorker: [
    async ({ screenReaderStartOptions }, use) => {
      if (!nvda.default()) return use();
      await nvda.start(screenReaderStartOptions);
      try {
        await use();
      } finally {
        await nvda.stop().catch(() => {});
      }
    },
    { scope: "worker", auto: true },
  ],

  screenReader: async ({ page, screenReaderStartOptions }, use) => {
    const sr = screenReader as ScreenReaderPlaywright;
    if (nvda.default()) {
      sr.navigateToWebContent = ({ capture } = {}) =>
        navigateNVDAtoWebContent({
          nvda,
          page,
          applicationName: chromiumWindowName,
          capture,
        });
      await use(sr);
      return;
    }
    sr.navigateToWebContent = ({ capture } = {}) =>
      navigateVoiceOverToWebContent({
        voiceOver,
        page,
        applicationId: chromiumApplicationId,
        capture,
      });
    await screenReader.start(screenReaderStartOptions);
    try {
      await use(sr);
    } finally {
      await screenReader.stop().catch(() => {});
    }
  },
});
