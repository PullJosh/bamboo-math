# How reliably ariaNotify and live regions reach each screen reader

Research for [#66](https://github.com/PullJosh/math-libraries/issues/66), feeding [#73](https://github.com/PullJosh/math-libraries/issues/73) ("Decide: what the hidden textarea holds and how announcements are delivered"). Researched 2026-10-11. Throwaway branch, never merged.

**Question.** How reliably do `element.ariaNotify()` and ARIA live regions reach NVDA, JAWS, VoiceOver on macOS and ChromeVox (first class), and VoiceOver on iOS and TalkBack (second tier), in current browsers, while focus is in a textarea and the user is typing quickly?

Labels used below:

- **Confirmed**: read directly in a primary source (spec, browser or screen reader source code, browser-compat-data, vendor release notes, a vendor engineer's bug comment).
- **Reported**: a practitioner's test write-up, or a bug report not from a vendor. Credible, but not something I could check.
- **Inferred**: my reading of how confirmed facts combine. Check by hand before relying on it.

## The short answer

1. **ariaNotify cannot be the only channel.** On ChromeOS, browser-compat-data says the method "is exposed but announcements are never spoken". ChromeVox's source has no handler for the event. So ChromeVox, which is first class for us, gets nothing from ariaNotify. On iOS, the only hands-on test predates Safari 27, and Apple's own engineer closed the WebKit tracker with "some downstream AT changes are also needed". On macOS, VoiceOver drops an announcement when another accessibility event fires at the same moment, in every browser. Typing in a textarea fires exactly that kind of event.
2. **Live regions reach every target screen reader**, as long as the region already exists before it changes and the text actually changes. None of them reliably _interrupt_ stale speech, though.
3. **"High" priority and "assertive" do not mean "interrupt" in practice.** NVDA never cancels speech for either one (source). ChromeVox queues assertive updates that arrive within 5 seconds of the previous one (source). JAWS queues assertive messages too (Freedom Scientific tracker). What _does_ clear stale speech on NVDA is the user's own keypress: by default NVDA cancels speech on every key. On every other screen reader, the input has to avoid building a backlog itself, by sending fewer, shorter messages.
4. **The textarea is a competitor.** On macOS, if the hidden textarea's value or selection changes on a keystroke, VoiceOver tends to speak that change and drop our announcement. So "what the textarea holds" and "how announcements are delivered" really are one decision, as #73 already says.

**What this suggests for #73 (inferred):** build one announcer with a **live-region backend as the baseline on every platform**. Treat ariaNotify as an optional backend, turned on only where hand testing shows it beats the live region (Windows is the likeliest candidate). Never send the same message through both. Coalesce announcements to the latest state rather than queueing every keystroke. Keep the textarea's own events from competing on macOS. Details are under "Implications for #73".

## Support per combination

| Screen reader + browser         | ariaNotify                                                                                                                                     | Live regions                                                                                               | Evidence                                                                                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| NVDA + Chrome/Edge (Windows)    | Works. Goes through UIA notifications.                                                                                                         | Works.                                                                                                     | ariaNotify: Chromium source (confirmed). NVDA source (confirmed). Tested in Chrome 149 and Edge 148 with NVDA 2026.1.1 (reported). |
| NVDA + Firefox (Windows)        | Works.                                                                                                                                         | Works.                                                                                                     | Tested in Firefox 151 with NVDA 2026.1.1 (reported). Gecko's Windows path not read.                                                |
| JAWS + any (Windows)            | **Unknown.** No public test found.                                                                                                             | Works, with long-standing quirks.                                                                          | No ariaNotify issues on Freedom Scientific's tracker. Live-region defects are listed below.                                        |
| VoiceOver + Safari (macOS)      | Ships in Safari 27. Dropped if another event fires at the same time.                                                                           | Works. Safari 27.2 fixed a re-announce bug.                                                                | BCD note (confirmed). Safari release notes (confirmed).                                                                            |
| VoiceOver + Chrome/Edge (macOS) | Implemented. Same drop-on-competing-event problem. One practitioner says it "definitely" doesn't work.                                         | Works when the browser window is active.                                                                   | Chromium source (confirmed). BCD#29610, a Microsoft engineer's test (reported). Interop#1387 comment (reported).                   |
| VoiceOver + Firefox (macOS)     | Same as Safari, per BCD.                                                                                                                       | Only assertive, `alert` and `log` regions were announced in TetraLogical's test.                           | BCD (confirmed). TetraLogical (reported).                                                                                          |
| **ChromeVox (ChromeOS)**        | **Never spoken.**                                                                                                                              | Works. Polite updates queue. Assertive updates flush only if more than 5 s have passed since the last one. | BCD note (confirmed). ChromeVox source (confirmed).                                                                                |
| VoiceOver + Safari (iOS)        | **Unknown on iOS 27.** Failed on iOS 26.5, before Safari shipped it.                                                                           | Works, with the identical-repeat problem.                                                                  | Practitioner test (reported). WebKit tracker (confirmed).                                                                          |
| TalkBack + Chrome (Android)     | **Conflicting.** A practitioner says it worked in Chrome 148. Chromium's Android code has no handler, and Core-AAM defines no Android mapping. | Works. Chrome/TalkBack even announces regions that are already filled at page load.                        | Practitioner test (reported). Chromium source (confirmed). TetraLogical (reported).                                                |
| TalkBack + Firefox (Android)    | Worked in Firefox 151.                                                                                                                         | Works for polite, assertive and `log` regions.                                                             | Practitioner test (reported).                                                                                                      |

### Details behind the table

**Spec mappings (Core-AAM, confirmed).** "high" maps to UIA `NotificationProcessing_ImportantAll` and "normal" to `NotificationProcessing_All`. On macOS (AX API), they map to `NSAccessibilityPriorityHigh` and `NSAccessibilityPriorityMedium` on `NSAccessibilityAnnouncementRequestedNotification`. ATK and AT-SPI get assertive and polite. MSAA/IA2 has "no implementation specified". There, and on ATK before 2.50, the browser _may_ fake it with a hidden live region. **There is no Android row at all.** The ARIA spec also says to abort if the node "is excluded from the accessibility tree", so calling ariaNotify on an `aria-hidden` or `display: none` element silently does nothing.

**Chromium (confirmed from source on `main`):**

- **Windows.** Chrome calls `UiaRaiseNotificationEvent`, but only when its UIA provider is on (the default) and a UIA client is listening. Otherwise it falls back to "extra announcement nodes", the hidden-live-region trick.
- **macOS.** Chrome posts `NSAccessibilityAnnouncementRequestedNotification` with Medium or High priority. A code comment notes that announcements need an active window.
- **Android.** `browser_accessibility_manager_android.cc` lists `ARIA_NOTIFICATIONS_POSTED` under "Currently unused events". The base class's handler is empty.
- **ChromeOS.** The event reaches the automation API, but no ChromeVox file subscribes to it. Blink's `runtime_enabled_features.json5` turns `AriaNotify` on for Android, Win, Mac and Linux, and does not list ChromeOS.

**browser-compat-data (confirmed, `api/Element.json`, current `main`).** Chrome 141, Firefox 150, Safari 27. The `partial_implementation` flag was removed from Chromium in BCD PR #30571 on 2026-09-22. That PR also rewrote the notes:

- "On macOS, an announcement may not be spoken if another accessibility event fires at the same time; VoiceOver announces the competing event instead. This is a VoiceOver limitation and affects other browsers on macOS in the same way."
- "On ChromeOS, the method is exposed but announcements are never spoken."

The earlier note had said: "Fully supported on Windows and Linux, no support on ChromeOS. Method exposed on macOS, but notifications are not reliably spoken."

**The macOS failure is our exact scenario.** In BCD#29610, the reporter (who added the original caveat) reproduced it with MDN's shopping-list example. The note fires as expected when the user clicks or tabs to Submit. If the user presses Enter _in the text input_, which clears the input, VoiceOver speaks the input's value change and drops the announcement. He saw "nearly identical behavior" in Edge and Firefox. A keystroke in our hidden textarea that changes its value or caret is the same kind of competing event. **(Inferred: ariaNotify after a keystroke on macOS will often be lost, unless the textarea itself generates no event.)**

**WebKit (confirmed).** James Craig (Apple) wrote on the WebKit tracker (bug 304006, 2025-12) that the WebKit side was done and he was "Waiting on VoiceOver-side changes". When he closed it in January 2026, he wrote "some downstream AT changes are also needed". On iOS, WebKit relays the notification to the UI process. On macOS it posts ARIA-specific priority, interrupt and language keys, which are richer than what Chrome sends. Safari 27 release notes: "Added support for the ariaNotify API" (166338108). Safari 27.2: "Fixed VoiceOver repeating text it had already announced when a page streams content by re-rendering an aria-live region".

**VoiceOver focus caveat (reported, Ariakit's measured design notes, issue ariakit#7235).** VoiceOver announced a live region "only while the VoiceOver cursor is inside the web area". Parked in the menu bar, the same update was silent. The notes also say `Element.ariaNotify` "suppresses notifications when focus leaves the web content". This matters less for us, since the user is typing in our textarea, but it is a lab gotcha.

## Priority and politeness: what actually interrupts

| Screen reader               | `priority: "high"`                                           | `priority: "normal"` | `assertive`                                                                                       | `polite`                  | Typing a key                                                                                             |
| --------------------------- | ------------------------------------------------------------ | -------------------- | ------------------------------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------- |
| NVDA (Chrome/Edge, via UIA) | Spoken at normal priority. Does **not** cancel speech.       | Same                 | Queued _next_, after the current utterance. Does not cancel it.                                   | Queued normally           | **Cancels all speech** (default setting)                                                                 |
| ChromeVox                   | n/a (never spoken)                                           | n/a                  | Flushes earlier live speech only if the last live update was more than 5 s ago. Otherwise queued. | Always queued             | Typing echo flushes only its own speech category, not live-region speech (inferred from the queue modes) |
| JAWS                        | unknown                                                      | unknown              | Not immediate. Queued messages are not discarded.                                                 | Queued                    | unknown                                                                                                  |
| VoiceOver (macOS)           | Maps to High priority. Interruption behavior not documented. | Medium               | WebKit maps it to High                                                                            | WebKit maps it to **Low** | unknown                                                                                                  |

Sources:

- **NVDA, confirmed** (`nvaccess/nvda` master). In `event_UIA_notification`, only `MostRecent` and `ImportantMostRecent` call `speech.cancelSpeech()`. Chrome sends `All` or `ImportantAll`, matching Core-AAM, so neither priority interrupts. NVDA also ignores notifications from background apps. Live regions go through `nvdaControllerInternal_reportLiveRegion`: assertive is spoken with `Spri.NEXT`, polite with `Spri.NORMAL`. The text is also flashed in braille, and nothing is spoken if "Report dynamic content changes" is off. The UIA notification path does _not_ check that setting (inferred from the code). `config/configSpec.py` has `speechInterruptForCharacters = boolean(default=true)`, and `keyboardHandler.py` cancels speech on each such key.
- **ChromeVox, confirmed** (`chromevox/mv3/background/live_regions.ts`). `LIVE_REGION_QUEUE_TIME_MS = 5000`. Updates are force-queued if they are polite, if the page isn't focused, or if they're not in the current range's tree. Updates to the same node within 20 ms are dropped. Regions marked `aria-busy` are skipped. Typed-text echo (`editing/editable_text_base.ts`) uses `CATEGORY_FLUSH` on the `NAV` category, while live regions use the `LIVE` category.
- **JAWS, reported** (FreedomScientific/standards-support). #284: with JAWS 2020 plus Chrome, Firefox or IE11, a button name was spoken before an assertive region, so "aria-live=assertive regions are not immediately announced in JAWS". #782: assertive messages lag and play as a queue. Steve Faulkner notes there that ARIA puts no MUST on assistive technology to discard earlier messages. JAWS-test's advice in the same thread is to wait until typing pauses rather than announce on every keystroke. Other open live-region issues: #290 (`aria-atomic`), #876 (Firefox plus `aria-atomic="true"`: not read), #788 (repeats earlier added nodes under `aria-relevant="additions"`), #723 (long text not read), #919 (JAWS 2025: assertive spoken _after_ focus speech, a regression).
- **ARIA's own text, confirmed.** Polite updates are announced "at the next graceful opportunity, such as … when the user pauses typing". Assertive "could potentially clear the speech queue", which is not a requirement.
- **A third-party report I did not rely on.** An NVDA issue claiming "high" doesn't jump the queue (nvaccess/nvda#20872) was closed by NV Access as AI spam. The NVDA source above says the same thing independently.

**Takeaway (inferred).** No API-level priority reliably cuts off stale speech across our targets. Only NVDA, through its keypress cancel, cleans up after itself. The input must keep stale speech from building up: send one short message per user action, replace pending ones rather than queueing them, and use assertive or high only for genuine errors, not for every echo.

## Repeating identical messages

- **Live regions, confirmed by mechanism.** Setting a region to the text it already has is not a change, so no event fires. ChromeVox also only reacts to tree changes such as node creation or text change. WordPress's `speak()` (`@wordpress/a11y`) clears the region, then appends a no-break space whenever a message equals the previous one: "Safari + VoiceOver don't announce repeated, identical strings." Ariakit's notes go a step further and append a fresh text node per message, removing it afterwards, because "screen readers notice additions reliably and edits unreliably". They cite Ionic forcing new nodes because NVDA missed changes to a reused node.
- **ariaNotify.** Each call is a separate event, so identical repeats are not deduplicated by the browser (inferred from the Chromium and WebKit code paths). Whether each screen reader speaks two identical notifications in a row is unverified.
- **Combining.** MDN says only the most recent ariaNotify is "normally" spoken, and that combining several messages into one string is "more reliable". Ariakit measured that three live-region appends in the same frame came out as one utterance, so one silence loses all three.

## Where live regions must sit and how early they must exist

All confirmed or reported, from TetraLogical (Patrick Lauke, updated 2026-04-07), Scott O'Hara (2022) and the ARIA spec:

- **The region must exist, empty, before it changes.** Inserting an already-filled region, or switching it from `display: none` to visible, is "effectively the same" as not having one, and is "consistently the least supported" approach. Add the empty container first, then write into it after a short delay. Assistive technology conveys "only changes to a live region, not the initial contents".
- **For us (inferred):** create the regions when the input mounts, or once per document. Never create one inside the first announcement. Expect the very first message after mount to be at risk on slow screen readers.
- **Visually hidden, not hidden.** Use clip-style visually-hidden CSS. Never use `display: none`, `visibility: hidden`, `aria-hidden` or `hidden`. The ariaNotify precondition (node not excluded from the accessibility tree) applies to the element we call it on too.
- **Keep it outside inert or modal sweeps.** Ariakit measured an announcer that a modal dialog had made inert: on NVDA it was "silent, not merely unreachable". If the input is ever used inside a modal dialog, the region must live inside that dialog, or be exempted from the sweep.
- **Separate regions for polite and assertive**, with roles `status` and `alert`, or `log`. Don't use `role="alert"` for routine echo: NVDA and JAWS say "Alert" first, and VoiceOver plays a sound. Mixing `role` with an explicit `aria-live` ("belt and braces") surfaces more bugs, per TetraLogical.
- Avoid `aria-atomic="true"` on Firefox (JAWS #876, Firefox bug 1885011).
- **Not checked:** live regions inside shadow DOM. Our input may render into one; test this.

## How the two channels interact

- MDN: "`aria-live` announcements will take priority over `ariaNotify()` announcements." No spec text backs this.
- **Inferred mechanism on NVDA:** an assertive live region uses `Spri.NEXT`, while a UIA notification is spoken at default priority, so a live region jumps ahead. On Windows, the two also travel separate paths (IA2 live region versus UIA notification), so their relative order is not guaranteed.
- On macOS, WebKit sends live regions through the _same_ `AnnouncementRequested` notification as ariaNotify. Polite regions get `NSAccessibilityPriorityLow`, and the notification is flagged `IsLiveRegion`.
- **Practical consequence (inferred):** sending a message through both channels risks doubled speech on some platforms and reordering on others. Pick exactly one channel per platform.

## Implications for #73 (inferred, for the decision ticket to weigh)

1. **One announcer, two backends, and live region is the default.** A feature check on `"ariaNotify" in Element.prototype` is not enough to pick ariaNotify:
   - On ChromeOS, BCD says the method is exposed but never spoken. The Blink flag file suggests it may not be exposed at all. Hand-check which is true.
   - macOS loses announcements during typing in every browser.
   - iOS is unproven.
2. **Coalesce, don't queue.** Keep at most one pending announcement and overwrite it. If speech should wait for a pause in typing, debounce briefly (the length is a lab question). Never rely on assertive or high to cut stale speech.
3. **The textarea must not fight the announcer on macOS.** If each keystroke changes the textarea's value or caret in a way VoiceOver reports, VoiceOver will tend to speak that instead of our message. Either keep the textarea's accessible value and selection stable, or make what VoiceOver echoes _be_ the message. This ties directly to #65's findings on what screen readers say on their own.
4. **Handle repeats in the live-region backend.** Use delete-then-append text nodes, or clear and alternate a trailing no-break space, so "2, 2" is spoken twice.
5. **Create the regions on mount**, visually hidden, empty, outside any inert sweep, with polite and assertive kept separate.
6. **NVDA users can silence live regions** with "Report dynamic content changes" (NVDA+5). The UIA ariaNotify path ignores that setting. Decide whether that difference matters.

## Must be verified by hand

The rough lab (#71) should cover these, roughly in priority order:

1. **ChromeVox** (Chromebook, current stable): is `ariaNotify` exposed at all (`typeof Element.prototype.ariaNotify`)? Is anything spoken? Live regions while typing fast: do polite and assertive updates pile up, and does typing cut them off?
2. **VoiceOver + Safari and VoiceOver + Chrome on macOS:**
   - ariaNotify vs a live region fired right after a keystroke in the hidden textarea, for each candidate of what the textarea holds (empty, a stable placeholder, a mirror of the content).
   - Does `priority: "high"` or `assertive` ever interrupt?
   - Identical repeats.
3. **VoiceOver + Safari on iOS 27:** does ariaNotify speak at all? Do live regions speak while the on-screen keyboard is up?
4. **JAWS** (current version, with Chrome): ariaNotify at all? Live regions while typing, assertive queueing, identical repeats.
5. **NVDA + Chrome and NVDA + Firefox:** confirm the keypress cancel gives clean "latest only" speech with both channels. Confirm the UIA path still speaks with dynamic content reporting off. Check the order when a live region and an ariaNotify fire together.
6. **TalkBack + Chrome on the Android emulator:** settle the conflict between the practitioner's "works" and Chromium's missing Android handler. That test may have used a polyfill.
7. **Live regions inside shadow DOM**, if the input renders into one, on each screen reader above.
8. **The first announcement after mount:** how long must the empty region exist before its first write?

## Sources

Primary:

- MDN, [Element: ariaNotify()](https://developer.mozilla.org/en-US/docs/Web/API/Element/ariaNotify)
- browser-compat-data: [`api/Element.json`](https://github.com/mdn/browser-compat-data/blob/main/api/Element.json), [#29610](https://github.com/mdn/browser-compat-data/issues/29610), [PR #30571](https://github.com/mdn/browser-compat-data/pull/30571), [#30532](https://github.com/mdn/browser-compat-data/issues/30532)
- W3C ARIA editor's draft, [ARIANotifyMixin](https://w3c.github.io/aria/#ARIANotifyMixin) and [aria-live](https://w3c.github.io/aria/#aria-live). Core-AAM [ariaNotify mapping](https://w3c.github.io/core-aam/#arianotifymixin-map-arianotify) (read from `w3c/aria` `core-aam/index.html`).
- Chromium source (`main`, via the GitHub mirror):
  - `ui/accessibility/platform/browser_accessibility_manager{,_win,_mac,_auralinux}.*`
  - `content/browser/accessibility/browser_accessibility_manager_android.cc`
  - `ui/accessibility/platform/ax_platform.{h,cc}`
  - `third_party/blink/renderer/platform/runtime_enabled_features.json5`
  - `chrome/browser/resources/chromeos/accessibility/chromevox/mv3/background/live_regions.ts`
  - `.../editing/editable_text_base.ts`
- Chrome 141 [release notes](https://developer.chrome.com/release-notes/141#aria_notify_api)
- WebKit source: `Source/WebCore/accessibility/{mac/AXObjectCacheMac.mm,ios/AXObjectCacheIOS.mm}`. WebKit bugs [302136](https://bugs.webkit.org/show_bug.cgi?id=302136), [303974](https://bugs.webkit.org/show_bug.cgi?id=303974), [304006](https://bugs.webkit.org/show_bug.cgi?id=304006).
- Safari [27](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes) and 27.2 release notes
- Mozilla bugs [2005588](https://bugzilla.mozilla.org/show_bug.cgi?id=2005588) (meta), [2010238](https://bugzilla.mozilla.org/show_bug.cgi?id=2010238), [2018095](https://bugzilla.mozilla.org/show_bug.cgi?id=2018095)
- NVDA source (`master`): `source/NVDAObjects/UIA/__init__.py`, `source/NVDAHelper/__init__.py`, `source/config/configSpec.py`, `source/keyboardHandler.py`
- Freedom Scientific [standards-support](https://github.com/FreedomScientific/standards-support) issues #284, #290, #723, #782, #788, #876, #919

Practitioners and secondary sources:

- TetraLogical, [Why are my live regions not working?](https://tetralogical.com/blog/2024/05/01/why-are-my-live-regions-not-working/) (Patrick Lauke, updated 2026-04-07)
- Scott O'Hara, [Are we live?](https://www.scottohara.me/blog/2022/02/05/are-we-live.html)
- [How good is browser support for the ARIA Notify API?](https://oidaisdes.org/blog/aria-notify-browser-support/) (2026-06-03, hands-on tests)
- web-platform-tests [interop#1387](https://github.com/web-platform-tests/interop/issues/1387)
- WordPress `@wordpress/a11y` [`filter-message.ts`](https://github.com/WordPress/gutenberg/blob/trunk/packages/a11y/src/shared/filter-message.ts)
- Ariakit [#7235](https://github.com/ariakit/ariakit/issues/7235) (measured NVDA and VoiceOver notes)
