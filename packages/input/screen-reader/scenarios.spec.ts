// Runs the Scenarios marked `screenReader: true` on a real screen reader:
// NVDA on Windows, VoiceOver on a Mac (the automated testing strategy, #79).
// Each step's expected announcement must appear in what was spoken; the full
// spoken log goes to `spoken-log/`. See README.md for running it.

import { screenReaderTest as test } from "@guidepup/playwright";
import { expect, type Page } from "@playwright/test";
import type { KeyPress } from "../src/index.js";
import { editingScenarios, scenarios } from "../src/fixtures/index.js";
import { screenReaderRuns, type ScreenReaderPlatform } from "./runs.js";
import { appendSpokenLog } from "./spoken-log.js";
import { spokenIncludes } from "./spoken.js";
import { captureDesktop, diag, watchBrowser } from "./diagnose.js"; // [DEBUG-nvda7]

// [DEBUG-nvda7]
test.beforeEach(async ({ browser }, testInfo) => {
  await watchBrowser(browser);
  diag(
    `TEST START ${testInfo.title} repeat=${testInfo.repeatEachIndex} retry=${testInfo.retry}`,
  );
});
test.afterEach(({}, testInfo) => {
  diag(
    `TEST END ${testInfo.status} ${testInfo.error?.message?.split("\n")[0] ?? ""}`,
  );
  if (testInfo.status !== testInfo.expectedStatus) captureDesktop(testInfo);
});

const platform: ScreenReaderPlatform =
  process.platform === "win32" ? "windows" : "mac";
const screenReaderName = platform === "windows" ? "NVDA" : "VoiceOver";
const runs = screenReaderRuns({ scenarios, editingScenarios }, platform);

/**
 * How long to keep listening after each action. Messages go out a tick after
 * a key press (ADR 0021), and the screen reader then needs time to speak.
 */
const listen = 500;

/**
 * How long to keep listening after Tab moves focus into the input. The screen
 * reader speaks the textarea's name and role before the expression is read.
 */
const listenOnFocus = 1500;

/** The press as Playwright names it, as in "Alt+Shift+KeyR". */
function playwrightKey(press: KeyPress): string {
  const modifiers = [
    press.ctrl && "Control",
    press.alt && "Alt",
    press.shift && "Shift",
    press.meta && "Meta",
  ].filter(Boolean);
  // The physical key when modifiers are held, since they can change `key`, as
  // Option does on a Mac.
  const key = modifiers.length > 0 && press.code ? press.code : press.key;
  return [...modifiers, key].join("+");
}

test.use({
  screenReaderStartOptions: {
    capture: true,
    // VoiceOver speaks a usage hint a moment after focus lands. Guidepup only
    // reads the last phrase, so a hint landing just after an announcement
    // replaces it before it's read. No Scenario checks hints.
    ...(platform === "mac" && {
      settings: {
        SCRShouldOutputVOInstructions: false,
        SCRShouldOutputMoreContentRotorHelpTag: 0,
      },
    }),
  },
});

test.describe(screenReaderName, () => {
  for (const run of runs) {
    test(run.id, async ({ page, screenReader }, testInfo) => {
      const log: string[] = [`# ${run.id} (attempt ${testInfo.retry + 1})`];

      /** Does `action`, and gives what the screen reader said meanwhile. */
      async function hear(
        label: string,
        action: (page: Page) => Promise<void>,
        listenFor = listen,
      ) {
        const { spokenPhrase } = await screenReader.capture(
          async () => {
            await action(page);
            await page.waitForTimeout(listenFor);
          },
          { capture: true },
        );
        log.push(`${label}: ${spokenPhrase}`);
        return spokenPhrase;
      }

      function check(
        spoken: string,
        expected: string | undefined,
        label: string,
      ) {
        if (expected === undefined) return;
        expect
          .soft(
            spokenIncludes([spoken], expected),
            `${label} should say "${expected}", but ${screenReaderName} said "${spoken}"`,
          )
          .toBe(true);
      }

      page.context().on("close", () => diag("context closed")); // [DEBUG-nvda7]
      try {
        await page.goto(
          `/?${new URLSearchParams({ platform, scenario: run.id })}`,
        );
        const textarea = page.locator("textarea");
        await textarea.waitFor();
        diag(
          `navigateToWebContent, page title ${JSON.stringify(await page.title())}`,
        ); // [DEBUG-nvda7]
        await screenReader.navigateToWebContent();
        diag("navigateToWebContent done"); // [DEBUG-nvda7]

        // Into the input with Tab, as a user would. The screen reader may say
        // nothing when focus is moved by script.
        await page.locator("#before").focus();
        const focused = await hear(
          "focus",
          (page) => page.keyboard.press("Tab"),
          listenOnFocus,
        );
        await expect(textarea).toBeFocused();
        check(focused, run.focus, "Focusing the input");

        for (const [i, step] of run.steps.entries()) {
          const key = playwrightKey(step.press);
          const label = `step ${i + 1}, ${key}`;
          const spoken = await hear(label, (page) => page.keyboard.press(key));
          check(spoken, step.announcement, label);
        }
      } finally {
        const text = log.join("\n") + "\n\n";
        appendSpokenLog(screenReaderName, text);
        await testInfo.attach("spoken.txt", {
          body: text,
          contentType: "text/plain",
        });
      }
    });
  }
});
