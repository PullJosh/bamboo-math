# Screen reader suite

Runs chosen Scenarios on real screen readers with [Guidepup](https://www.guidepup.dev/): NVDA on Windows, VoiceOver on macOS (the automated testing strategy, #79). It's separate from `pnpm test`, since screen readers need a headed browser and run one test at a time.

## What it checks

- **Which Scenarios:** only those marked `screenReader: true` in `src/fixtures`, a small set covering each first-class behavior: typing, moving across beads, entering and leaving slots, edges, selection, focus, each review command and Tab. `runs.ts` picks them; a marked Scenario the suite can't run (a custom bead type, a clipboard step) fails loudly. An editing Scenario pinned to one platform runs only on that platform's screen reader.
- **Each run:** `page.ts` mounts one input as the Scenario starts. The test focuses it, then presses each step's keys, and checks that the step's expected announcement (at the default verbosity) appears in what the screen reader said, ignoring case, punctuation and spacing (`spoken.ts`). It's never an exact match, since screen readers add their own words. A Scenario's `focus` is checked against what focusing said.
- **The spoken log:** everything each screen reader said, step by step, goes to `spoken-log/NVDA.txt` or `spoken-log/VoiceOver.txt`, and is attached to each test. CI uploads it as the `spoken-log-nvda` or `spoken-log-voiceover` artifact.
- **Not checked:** keys are sent through Playwright, not the operating system, so the screen reader never sees them. That keeps runs steady, but it means the screen reader's own echo of typed characters and caret moves isn't tested, nor which keys it would swallow. A step whose announcement is `null` (says nothing) isn't checked.
- **NVDA runs for the whole worker:** VoiceOver restarts for every test, as in Guidepup's own fixture, but NVDA starts once and quits only after the browser has closed (`fixture.ts`). Quitting NVDA between tests made Chrome crash on its next window about 1 test in 30 in CI (#136).
- **VoiceOver hints are off:** Guidepup reads only VoiceOver's last phrase after each step, so the usage hint VoiceOver speaks a moment after focus could replace an announcement before it was read. The suite starts VoiceOver with hints off (`SCRShouldOutputVOInstructions` and `SCRShouldOutputMoreContentRotorHelpTag`), in Guidepup's own copy of VoiceOver's settings, not yours. Any other late speech can still swallow an announcement the same way.

## CI

`.github/workflows/screen-readers.yml`: NVDA on `windows-2025` for every pull request and push to `main`, VoiceOver on `macos-15` for pushes to `main`. An NVDA failure fails the workflow, and a VoiceOver failure doesn't. NVDA stops at 10 minutes and VoiceOver, about three times slower, at 14.

## Running it locally

On a Mac, the suite drives VoiceOver itself: it turns VoiceOver on, moves its cursor and reads what it said. Don't use the Mac while it runs.

1. **Once per machine**, let Guidepup control the screen reader. This changes system settings (on macOS: VoiceOver's "Allow VoiceOver to be controlled with AppleScript", and privacy permissions for your terminal), so read Guidepup's [environment setup guide](https://www.guidepup.dev/docs/guides/automated-environment-setup) first:

   ```sh
   pnpm --filter @bamboo-math/input exec guidepup setup
   ```

   On macOS you may need to finish some steps by hand: Guidepup's [manual VoiceOver setup](https://www.guidepup.dev/docs/guides/manual-voiceover-setup).

2. **Once per Guidepup version**, install the screen reader assets (NVDA itself on Windows):

   ```sh
   pnpm --filter @bamboo-math/input exec guidepup install
   pnpm --filter @bamboo-math/input exec playwright install chromium
   ```

3. **Run the suite:**

   ```sh
   pnpm --filter @bamboo-math/input test:screen-reader
   ```

   Playwright's options go at the end, such as `-g "Tab"` to run only matching Scenarios, or `--list` to see which would run without starting a screen reader.

To try the runs by hand with any screen reader, serve the page and open the link it prints:

```sh
pnpm --filter @bamboo-math/input exec vite screen-reader
```

Without a `scenario` in the URL it lists every run; add `?platform=windows` for the runs NVDA gets.

## Marking a Scenario

Add `screenReader: true` to it. Keep the set small, since the jobs run serially on paid minutes: mark a Scenario only for a behavior no marked Scenario covers yet. Give `focus` the contents read aloud when the run should check what focusing says.
