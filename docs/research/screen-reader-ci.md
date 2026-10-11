# Research: automated testing with real and simulated screen readers in free CI

Ticket: [#70](https://github.com/PullJosh/math-libraries/issues/70) (map [#64](https://github.com/PullJosh/math-libraries/issues/64)), feeding [#79](https://github.com/PullJosh/math-libraries/issues/79) "Decide: the automated testing strategy for screen reader support".

Researched 2026-10-11. Labels used throughout:

- **Confirmed**: stated by a primary source (linked), or observed by running code.
- **Inference**: my reading of the evidence; not stated anywhere.

## Answer in brief

1. **Real screen readers in CI work today, but only cheaply on a public repo.** Guidepup drives VoiceOver on GitHub's macOS runners and NVDA on its Windows runners, and Guidepup's own repos run those jobs on every push. NVDA runs are steady. VoiceOver runs are less steady and can hang in setup. On a private repo on GitHub Free, macOS minutes are expensive enough that a VoiceOver job per push would use up the 2,000 included minutes fast. On a public repo, standard runners (Linux, Windows **and macOS**) are free and unlimited.
2. **Making the repo public is the one change that makes this free.** The license doesn't matter to billing. Only visibility does. Details are in [What going public changes](#what-going-public-changes).
3. **The virtual screen reader runs in our existing Vitest browser mode setup** (I ran it in Chromium, Firefox and WebKit). It captures live regions. It does **not** capture `ariaNotify`, it does **not** speak a textarea's value, and it says nothing when the caret moves or text is typed into a textarea. Since our input keeps focus in a hidden textarea, it can check what the input puts in live regions and how the textarea is labeled, and not much more.
4. **ChromeVox can't realistically be automated by us.** It only exists inside ChromeOS. Chromium tests it with its own `browser_tests`, which need a full ChromeOS-target Chromium build. Nothing like Guidepup supports it.

## 1. Guidepup with real screen readers

### What the packages are

- `@guidepup/guidepup`: the driver. "It enables testing for VoiceOver on MacOS and NVDA on Windows with a single API." Latest release is 0.35.0 (2026-10-01). **Confirmed**: [README](https://github.com/guidepup/guidepup), [releases](https://github.com/guidepup/guidepup/releases).
- `@guidepup/setup`: a CLI. `setup --ci` configures the OS for automation without prompts, and `install` downloads the screen reader assets the installed Guidepup version needs. Latest release is 0.29.2 (2026-10-10). Its README now also lists **Orca on Linux** (Ubuntu 26.04+, Debian 13+). **Confirmed**: [setup README](https://github.com/guidepup/setup).
- `@guidepup/playwright`: fixtures for Playwright Test (`voiceOverTest`, `nvdaTest`, `screenReaderTest`) plus `navigateToWebContent()`. Latest release is 0.19.1 (2026-08-16). **Confirmed**: [README](https://github.com/guidepup/guidepup-playwright).
- Orca support in the driver itself is still in progress: [guidepup#107](https://github.com/guidepup/guidepup/issues/107) is open. As of 2026-10-01 the maintainer lists `navigateToWebContent` for Orca and a failing live-region capture test as the main gaps. **Confirmed**. Don't plan on Orca for #79.

### Constraints on how tests run

- **Headed browsers only, one test at a time.** `screenReaderConfig` sets `workers: 1` and `fullyParallel: false` ("We can only run a single instance of Screen Readers"), plus `headless: false` ("Screen Readers don't work against headless browsers"). **Confirmed**: [src/screenReaderConfig.ts](https://github.com/guidepup/guidepup-playwright/blob/main/src/screenReaderConfig.ts).
- **VoiceOver needs macOS and NVDA needs Windows.** The docs recommend running screen reader tests as a separate CI job from the fast tests and caching the assets directory. **Confirmed**: [guidepup.dev CI/CD page](https://github.com/guidepup/guidepup.dev/blob/main/docs/getting-started/ci-cd.md).
- **Supported OS versions.** The README badges list macOS Sonoma, Sequoia, Tahoe and "Golden Gate" (27), and Windows Server 2022 and 2025. The support-matrix page lists VoiceOver on macOS 12 through 26. 0.35.0 added macOS 27 and errors on start for unsupported macOS versions. **Confirmed**: [README](https://github.com/guidepup/guidepup), [support matrix](https://github.com/guidepup/guidepup.dev/blob/main/docs/reference/support-matrix.md), [0.35.0 notes](https://github.com/guidepup/guidepup/releases/tag/0.35.0). Guidepup 0.34.0 bundles NVDA 2026.2. **Confirmed**: [0.34.0 notes](https://github.com/guidepup/guidepup/releases/tag/0.34.0).
- **GitHub's macOS images pre-enable AppleScript control of VoiceOver** (`defaults write com.apple.VoiceOver4/default SCREnableAppleScript -bool YES`). **Confirmed**: [runner-images configure-machine.sh](https://github.com/actions/runner-images/blob/main/images/macos/scripts/build/configure-machine.sh). VoiceOver automation on `macos-15` and `macos-26` was broken for about 18 months ([runner-images#11257](https://github.com/actions/runner-images/issues/11257)). The Guidepup maintainer confirmed on 2026-06-07 that `macos-14`, `macos-15`, `macos-15-intel`, `macos-26` and `macos-26-intel` all pass, and the issue was closed 2026-06-08. **Confirmed**.
- **Standard runner labels available today**: `macos-14`, `macos-15`, `macos-26`, `macos-latest` (= 26, arm64 M1), `macos-15-intel`, `macos-26-intel`; `windows-2022`, `windows-2025`, `windows-latest`, `windows-11-arm`. **Confirmed**: [supported-github-runners reusable in github/docs](https://github.com/github/docs/blob/main/data/reusables/actions/supported-github-runners.md).

### Reliability and run time (observed from Guidepup's own public CI)

These numbers come from `gh run list` on Guidepup's repos on 2026-10-11. **Confirmed** as observations. What they mean for us is **inference**.

| Workflow                                                | Last N runs | Success | Failure | Cancelled |
| ------------------------------------------------------- | ----------- | ------- | ------- | --------- |
| guidepup-playwright `test-nvda.yml` (2 OS × 2 browsers) | 30          | 30      | 0       | 0         |
| guidepup-playwright `test-voiceover.yml` (3 OS × 3 br.) | 30          | 19      | 11      | 0         |
| guidepup `playwright-nvda.yml`                          | 40          | 38      | 2       | 0         |
| guidepup `playwright-voiceover.yml` (3 OS × 3 browsers) | 40          | 24      | 5       | 11        |

- In the guidepup-playwright VoiceOver failures I opened, all 9 matrix jobs failed together on feature branches under active development. That points to code changes under test, not random flakiness (**inference**). I can't separate the two from run outcomes alone.
- The latest guidepup VoiceOver run (2026-10-11) shows two jobs (`macos-15`/`macos-26` with Firefox) **hanging in the `@guidepup/setup setup --ci` step until GitHub's 6-hour job limit cancelled them**. **Confirmed**. Any VoiceOver job we add needs a tight `timeout-minutes`.
- Open driver issues bear on VoiceOver reliability: `start()` can time out if any process command line contains "VoiceOver launchd -s" ([#159](https://github.com/guidepup/guidepup/issues/159)), and `voiceOver.start()` took 24–70 s on a physical Mac ([#155](https://github.com/guidepup/guidepup/issues/155)). **Confirmed**.
- **Run time**: each job in Guidepup's example suites took about 2–3 minutes wall clock, including setup, browser install and tests. NVDA jobs took about 2 minutes, VoiceOver jobs about 2–3 minutes. **Confirmed** (e.g. runs 32893419754 and 32893419713 in guidepup-playwright). A suite for our input would add time per scenario on top of that, since screen reader tests run serially (**inference**).
- **Queueing**: on the Free plan, at most 5 macOS jobs run concurrently ([Actions limits](https://docs.github.com/en/actions/reference/limits)). In a guidepup-playwright 9-job VoiceOver run, one job started 29 minutes after the others. **Confirmed**. Keep the macOS matrix small.

### Fit with our test setup (inference)

- Our DOM tests run in Vitest browser mode with three headless browser instances in parallel (`packages/input/vitest.config.ts`). Real screen reader tests need the opposite: headed, serial, and one OS screen reader per job.
- Guidepup runs in Node, so in theory a Vitest browser-mode test could reach it through [custom browser commands](https://vitest.dev/api/browser/commands), which run server-side. But Vitest runs each test inside an iframe of its orchestrator page. `navigateToWebContent()` and screen reader navigation would land in Vitest's UI chrome first, and nobody documents doing this.
- The supported, documented path is a **separate Playwright Test project** (`@playwright/test` + `@guidepup/playwright`) that loads a playground or fixture page, in its own CI job (`macos-*` for VoiceOver, `windows-*` for NVDA). The repo already pins `playwright` 1.64.0.
- Recommended shape for #79 if the repo goes public: one NVDA job (Windows, Chromium or Firefox) per push/PR. One VoiceOver job (macOS, Safari/WebKit or Chromium) either per push to `main` or nightly, marked non-blocking at first, with `timeout-minutes` of about 20.

## 2. GitHub Actions cost: private vs public

### Confirmed facts

- "GitHub Actions usage is **free** for **self-hosted runners** and for **public repositories** that use standard GitHub-hosted runners." [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions). The public-repo runner table says "Use of the standard GitHub-hosted runners is free and unlimited on public repositories." [Runner reference](https://github.com/github/docs/blob/main/data/reusables/actions/supported-github-runners.md). macOS standard runners are in that public table, so they're free too.
- **Private repos on GitHub Free** (personal account) include **2,000 minutes/month**, 500 MB artifact storage and 10 GB cache per repo. GitHub Pro includes 3,000 minutes. "If your account does not have a valid payment method on file, usage is blocked once you use up your quota." [Included quotas](https://github.com/github/docs/blob/main/data/reusables/billing/actions-included-quotas.md), [billing page](https://docs.github.com/en/billing/concepts/product-billing/github-actions).
- **Current per-minute rates** (standard runners, after the 2026-01-01 price change): Linux 2-core $0.006, Windows 2-core $0.010, macOS 3/4-core $0.062. Minutes are rounded up per job. [Runner pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing).
- **Larger runners are never free**, even on public repos, and can't use included minutes. [Runner pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing).
- **Public repos get bigger standard runners**: Linux and Windows x64 get 4 vCPU and 16 GB RAM (private: 2 vCPU and 8 GB). macOS is the same on both: 3-core M1 with 7 GB, or 4-core Intel with 14 GB. [Runner reference](https://github.com/github/docs/blob/main/data/reusables/actions/supported-github-runners.md).
- **Limits that apply either way**: 6 hours per job. On the Free plan, 20 concurrent jobs, at most 5 of them macOS. [Actions limits](https://docs.github.com/en/actions/reference/limits).

### Minute multipliers

- Current GitHub docs **no longer publish an explicit multiplier table**. The "Actions minute multipliers" article was renamed "Actions runner pricing" on 2025-10-30 and now lists only per-minute prices. Other pages still mention "minute multipliers" and link to the "Baseline minute costs" section. **Confirmed**: [github/docs commit 3d77b7e](https://github.com/github/docs/commit/3d77b7e3ca), [view-job-execution-time](https://docs.github.com/en/actions/how-tos/monitor-workflows/view-job-execution-time).
- **Inference**: included minutes are drawn down in proportion to price, as the old multipliers were (historically Linux 1×, Windows 2×, macOS 10×). At today's prices that's roughly Windows 1.7× and macOS 10× a Linux 2-core minute. In that case 2,000 included minutes ≈ **200 macOS minutes or ~1,200 Windows minutes a month**. I couldn't confirm this from current docs. Plan for the worst case.

### What this means on a private repo (inference)

- Our current Linux CI job counts against the 2,000 minutes. One extra VoiceOver job of ~5–10 minutes per push, at a 10× rate, costs 50–100 included minutes per push. That's 20–40 pushes a month before usage is blocked (no payment method on file). A single 6-hour setup hang like the one Guidepup just saw would cost 3,600 Linux-equivalent minutes on its own, more than the whole monthly allowance.
- An NVDA job is far cheaper but still noticeable.
- So on a private repo, real screen reader tests are only workable as manual, occasional runs (`workflow_dispatch`), and even then with a tight timeout.

### What going public changes

**Confirmed** unless marked:

- All standard GitHub-hosted runner minutes become free and unlimited: Linux, Windows, and macOS (including `macos-14/15/26` and the `-intel` labels). Storage quotas still apply.
- Linux and Windows jobs get 4 vCPU and 16 GB instead of 2 vCPU and 8 GB. macOS specs don't change.
- What doesn't change: larger runners stay paid, the 6-hour job limit, and the 5-concurrent-macOS-job cap.
- The license has no effect on billing. GitHub conditions free use only on the repo being public. Adding a license is the owner's own precondition for going public, not GitHub's. **Inference** drawn from the billing docs, which mention only visibility.
- Not researched in depth: going public also exposes workflows to fork pull requests. GitHub's defaults (no secrets for fork PRs, approval for first-time contributors) cover a repo with no secrets in CI like this one. **Inference**.

## 3. `@guidepup/virtual-screen-reader`

Version 0.33.0 (2026-09-20), MIT. It builds its own accessibility tree from the DOM, following ACCNAME, CORE-AAM, HTML-AAM and WAI-ARIA 1.2, and "should not replace but augment your screen reader testing". **Confirmed**: [README](https://github.com/guidepup/virtual-screen-reader).

### Spike: does it run in Vitest browser mode?

**Yes. Confirmed by running it.** I put a scratch project (not committed) on the same versions as `packages/input`: `vitest` 5.0.3, `@vitest/browser-playwright` 5.0.3, `playwright` 1.64.0, `@guidepup/virtual-screen-reader` 0.33.0. It ran with headless Chromium, Firefox and WebKit, imported via the package's normal `import { virtual } from "@guidepup/virtual-screen-reader"`, and needed no extra config. All 9 tests (3 × 3 browsers) passed in about 1.4 s. The package also ships an ESM browser build at `@guidepup/virtual-screen-reader/browser.js` and has a Web Test Runner (real-browser) example, though its own Vitest example uses jsdom. **Confirmed**: [package.json exports](https://github.com/guidepup/virtual-screen-reader/blob/main/package.json), [examples/](https://github.com/guidepup/virtual-screen-reader/tree/main/examples).

### What it captures

Each result below was the same in all three browsers.

| Question                  | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live regions              | **Yes.** Setting the text of an `aria-live="polite"` region logged `"polite: Entered fraction"`. It handles `aria-live`, `aria-atomic`, `aria-relevant` and the implicit live roles (`alert`, `log`, `status`, `alertdialog`). `aria-busy` isn't supported (a TODO). Announcements are logged with `polite: ` / `assertive: ` prefixes. It only sees mutations **inside the `container`** passed to `start()`. It detects changes with a `MutationObserver`, so it logs every change at once and models no queueing, interruption or timing. **Confirmed**: spike + [src/getLiveSpokenPhrase.ts](https://github.com/guidepup/virtual-screen-reader/blob/main/src/getLiveSpokenPhrase.ts), [src/observeDOM.ts](https://github.com/guidepup/virtual-screen-reader/blob/main/src/observeDOM.ts). |
| `ariaNotify`              | **No.** `document.ariaNotify("…")` existed in Playwright's Chromium and Firefox (not WebKit), and calling it logged nothing. The source has no reference to `ariaNotify`. **Confirmed**: spike + source search. (Only a DOM-observing tool could add it, by wrapping the method. **Inference**.)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Textarea value            | **No.** A labeled `<textarea>abc</textarea>` was announced as `"textbox, Math"`, without its value. `getAccessibleValue` handles `input`, `select`, `button`, `meter`, `option`, `progress`, `data` and `param`, not `textarea`. An `<input value="xyz">` by contrast was announced as `"textbox, Plain, xyz"`. **Confirmed**: spike + [getAccessibleValue.ts](https://github.com/guidepup/virtual-screen-reader/blob/main/src/getNodeAccessibilityData/getAccessibleValue.ts).                                                                                                                                                                                                                                                                                                               |
| Typing and caret movement | **No echo, no caret.** `virtual.type("d")` and `virtual.press("ArrowLeft")` in the textarea changed its value (`abcd`) and caret, but **logged nothing new**. In an `<input>`, typing re-announced the whole field (`"textbox, Plain, xyzw"`), not the character. The source never reads `selectionStart`/`selectionEnd`. **Confirmed**: spike + source search.                                                                                                                                                                                                                                                                                                                                                                                                                               |
| How keys are sent         | `press`/`type` go through `@testing-library/user-event`, i.e. synthetic DOM events, not OS key events. So it can't show which keys a real screen reader swallows in browse mode (that's #69). **Confirmed**: [src/Virtual.ts](https://github.com/guidepup/virtual-screen-reader/blob/main/src/Virtual.ts), package.json deps.                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### What that leaves it useful for (inference)

Our input keeps focus in a hidden `<textarea>` with `aria-roledescription="math input"` (`packages/input/src/dom/create-input.ts`). With the virtual screen reader we can assert:

- what the input writes to any live region (if #73 picks live regions), as a cross-browser regression test that runs in the existing `dom` Vitest project
- the textarea's role and accessible name as a screen reader would compute them

We **can't** use it to check:

- what a real screen reader echoes while typing in the textarea (#65)
- `ariaNotify` delivery
- caret or character reading
- browse/focus-mode key handling (#69)

For `ariaNotify`, a plain Vitest spy on `element.ariaNotify` / `document.ariaNotify` (wrapping the method) would assert on our announcements directly without a virtual screen reader. **Inference**, but a trivial one. More generally, unit-testing the **Announcement** strings the input produces, independent of the delivery channel, needs no screen reader tool at all.

## 4. ChromeVox

- ChromeVox lives in the Chromium tree (`chrome/browser/resources/chromeos/accessibility/chromevox`) and "All references to ChromeVox relate only to ChromeVox on Chrome OS". ChromeVox Classic, the old Web Store extension, is only "loosely related". **Confirmed**: [Chromium ChromeVox doc](https://chromium.googlesource.com/chromium/src/+/HEAD/docs/accessibility/os/chromevox.md).
- Chromium tests it with `browser_tests --gtest_filter=ChromeVox*` (end-to-end tests filter on `*ChromeVox*E2E*`). These need a Chromium build with `target_os = "chromeos"`. **Confirmed**: same doc.
- To run it on Linux at all, you build Chromium with `target_os = "chromeos"` from a full checkout, then install espeak-ng speech data by hand. The Google TTS engine only works on real devices. **Confirmed**: [ChromeVox on Desktop Linux](https://chromium.googlesource.com/chromium/src/+/HEAD/docs/accessibility/os/chromevox_on_desktop_linux.md).
- Guidepup doesn't support ChromeVox (its support matrix lists VoiceOver, NVDA and the virtual screen reader). **Confirmed**.
- **Inference**: automating ChromeVox against our page would mean building ChromeOS-target Chromium, which takes hours and a large disk, beyond a standard runner's 14 GB SSD. It would also mean writing our own harness. That isn't realistic in free CI. ChromeVox stays manual (Chromebook, or the ChromeOS-on-Linux build for a determined tester).

## What #79 needs to decide

1. **Go public or not.** If public: real screen reader CI is free. If private: real screen reader tests are manual, `workflow_dispatch`-only at most, and the 2,000 included minutes are the hard ceiling.
2. **Layers** (suggested, **inference**):
   - Unit tests of the Announcement strings (headless Vitest, no tool).
   - Virtual screen reader and/or `ariaNotify` spies in the existing `dom` Vitest browser project, for delivery and labeling across Chromium, Firefox and WebKit.
   - If public: a separate Playwright Test + `@guidepup/playwright` suite in its own jobs: NVDA on `windows-2025` per PR, VoiceOver on `macos-26` nightly or on `main`, non-blocking at first, with `timeout-minutes` of about 20 and assets cached.
   - JAWS ([guidepup#125](https://github.com/guidepup/guidepup/issues/125) open), ChromeVox, Orca (not yet in the driver), iOS VoiceOver and TalkBack: manual only, through the screen reader lab (#71/#72).
3. **What real screen reader tests should assert.** Keep them few and coarse (does the announcement arrive, does typing reach the page), since exact phrasing varies by screen reader version and VoiceOver runs are the least reliable.
