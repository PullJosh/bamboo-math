# Why Narrator in Firefox doesn't follow a click into the input

Research for [#83](https://github.com/PullJosh/math-libraries/issues/83), on the map [#64](https://github.com/PullJosh/math-libraries/issues/64). Symptom seen in [#72](https://github.com/PullJosh/math-libraries/issues/72): in Narrator with Firefox, after clicking a radio button in the lab's method switch and then clicking the input, the browser focus moves to the input, but Narrator keeps reading the radio button, and typing does nothing until Narrator's own focus is moved there by hand.

Researched 2026-10-11 against Gecko's source on `main`, Mozilla's bug tracker, Microsoft's Narrator and UI Automation (UIA) docs. Nothing here was run on a Windows machine; every "likely" below needs the hand checks at the end.

## Short answer

- **Most likely cause: the textarea's `pointer-events: none`.** Firefox marks any accessible whose frame doesn't receive pointer events as **off-screen**, and exposes that to Narrator as UIA `IsOffscreen = TRUE`. The input's hidden textarea is styled `pointer-events: none` (`packages/input/src/dom/create-input.ts`), so to Narrator the focused element is an off-screen edit field. The likely result is that Narrator doesn't move its cursor there, so it stays on the radio button, stays in scan mode, and eats the letter keys as navigation commands. This is a strong inference from Gecko's source, not a confirmed Narrator behavior.
- **Not the `mousedown` handler, most likely.** Firefox raises the UIA focus event for every focus change, script-driven or not, and the same handler works with Narrator in Chrome, NVDA and JAWS.
- **Not Narrator's scan mode by itself.** Scan mode explains why typing does nothing, but only because Narrator never treated the textarea as focused. Scan mode turns off on its own in an edit field Narrator does land on.
- **Other screen readers and browsers**: none of the other combinations in #72 showed it. NVDA and JAWS use IAccessible2 in Firefox, not UIA, and Chrome doesn't mark `pointer-events: none` elements off-screen.
- **Likely fix:** drop `pointer-events: none` from the textarea. Check by hand first (steps below); it is a one-line change in DevTools.

## Confirmed facts

### Narrator and scan mode

- Scan mode "automatically turns off in edit fields so you can enter text"; in scan mode, letters are navigation shortcuts (for example K jumps to the next link). Narrator + Space toggles it. ([Microsoft Support, Narrator chapter 3: Using scan mode](https://support.microsoft.com/en-us/windows/chapter-3-using-scan-mode-7b2af804-5a2f-90fd-b0e0-672f7cbbf2da))
- "Sync the Narrator cursor and system focus": "the Narrator cursor and the system cursor will be synchronized **when possible**." ([Microsoft Support, Narrator chapter 7: Customizing Narrator](https://support.microsoft.com/en-us/windows/chapter-7-customizing-narrator-ce950246-c915-0d44-9be6-fb474387a285))

So "Narrator keeps reading the radio button and typing does nothing" is exactly what happens when Narrator doesn't move its cursor to the newly focused edit field: it stays in scan mode on the radio button, and typed letters are taken as scan-mode commands and never reach the page.

### Firefox talks to Narrator through native UIA now

- Firefox 143 release notes: "Firefox now supports Windows UI Automation, which improves support for accessibility tools such as Windows Voice Access, Text Cursor Indicator and Narrator. This feature is part of a progressive roll out." ([Firefox 143 release notes](https://www.firefox.com/en-US/firefox/143.0/releasenotes/)); Firefox 145: "Microsoft UI Automation phased release rollout at 100%." ([Firefox 145 release notes](https://www.firefox.com/en-US/firefox/145.0/releasenotes/))
- The pref `accessibility.uia.enable`: 0 never, 1 always, 2 "enables it unless incompatible clients are detected". Native UIA is turned off when JAWS, NVDA or other Vispero products are detected, so those keep using IAccessible2. ([Bug 1956415](https://bugzilla.mozilla.org/show_bug.cgi?id=1956415), [intent to ship on dev-platform](https://www.mail-archive.com/dev-platform@mozilla.org/msg01578.html))
- So in #72, Narrator was the only screen reader talking to Firefox through UIA. Before native UIA, Narrator went through Windows' IAccessible2-to-UIA proxy, which also exposed `IsOffscreen` ([Bug 1972253](https://bugzilla.mozilla.org/show_bug.cgi?id=1972253)), so the cause below would apply there too.
- Native UIA in Firefox is still young: the meta bug is open, with open Narrator bugs and an unconfirmed "massive problems with events" report (about structure and text events, not focus). ([Bug 762769](https://bugzilla.mozilla.org/show_bug.cgi?id=762769), [Bug 2034113](https://bugzilla.mozilla.org/show_bug.cgi?id=2034113))

### Firefox raises the focus event unconditionally

In `accessible/windows/uia/uiaRawElmProvider.cpp`, every Gecko `EVENT_FOCUS` becomes `UiaRaiseAutomationEvent(uia, UIA_AutomationFocusChangedEventId)` with no conditions ([source](https://github.com/mozilla-firefox/firefox/blob/main/accessible/windows/uia/uiaRawElmProvider.cpp); focus events landed in Firefox 126, [Bug 1886618](https://bugzilla.mozilla.org/show_bug.cgi?id=1886618)). Gecko fires `EVENT_FOCUS` for script `focus()` the same as for a click. So Firefox almost certainly tells Narrator the textarea got focus; the question is what Narrator does with it.

### Firefox marks `pointer-events: none` elements off-screen

This is the chain, all from Gecko's source on `main`:

1. Out-of-process content (every web page) gets its state from `RemoteAccessible::State()`. For top-level tab content it adds `states::OFFSCREEN` when "our tab doc's viewport cache doesn't contain our ID". ([`accessible/ipc/RemoteAccessible.cpp`](https://github.com/mozilla-firefox/firefox/blob/main/accessible/ipc/RemoteAccessible.cpp))
2. The viewport cache is built in `LocalAccessible::BundleFieldsForCache` with `nsLayoutUtils::GetFramesForArea` over the scroll port, a hit test. The comment there says: "We don't add the ::OnlyVisible option here, because it means we always consider frames with pointer-events: none." ([`accessible/generic/LocalAccessible.cpp`](https://github.com/mozilla-firefox/firefox/blob/main/accessible/generic/LocalAccessible.cpp))
3. Without that option, the hit test is a pointer test, and `nsDisplayList.cpp` keeps a frame only if `IsFrameReceivingPointerEvents(f)`, which is `aFrame->Style()->PointerEvents() != StylePointerEvents::None`. ("For pointer tests, only pass through frames that are styled to receive pointer events.") ([`layout/painting/nsDisplayList.cpp`](https://github.com/mozilla-firefox/firefox/blob/main/layout/painting/nsDisplayList.cpp))
4. UIA `IsOffscreen` is read straight from that state: `(acc->State() & states::OFFSCREEN) ? VARIANT_TRUE : VARIANT_FALSE` ([`uiaRawElmProvider.cpp`](https://github.com/mozilla-firefox/firefox/blob/main/accessible/windows/uia/uiaRawElmProvider.cpp)).

`opacity: 0` alone does **not** do this: `nsIFrame::BuildDisplayListForStackingContext` skips zero-opacity frames only when painting ([`layout/generic/nsIFrame.cpp`](https://github.com/mozilla-firefox/firefox/blob/main/layout/generic/nsIFrame.cpp)), and the opacity-zero skip in `nsDisplayOpacity::HitTest` applies only to visibility hit tests, which the viewport cache doesn't use. The 1px size doesn't either, as long as the box is in the scroll port.

### What the input does

`createInput` styles the hidden textarea `position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none` and, on `mousedown` anywhere else in the input, calls `preventDefault()` and `textarea.focus()` (ADR 0013). So the focused element is, in Firefox's tree, an edit field with `IsOffscreen = TRUE`.

UIA's own definition: `IsOffscreen` means "entirely scrolled out of view ... or collapsed out of view"; "if the element has a clickable point that can cause it to receive the focus, the element is considered to be on-screen". ([Automation Element Property Identifiers](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-automation-element-propids)) A focused element reporting off-screen is contradictory by that definition, which is the kind of input a client is free to discard.

## Inference (not confirmed)

- **Narrator likely ignores, or can't move its cursor to, a focused element that reports `IsOffscreen = TRUE`.** No Microsoft document says so, and no bug report says so; it is the only Firefox-only, Narrator-only difference found that matches the symptom. Narrator's docs only promise to sync "when possible".
- **The radio button probably isn't special.** It is just what Narrator was on. The same should happen after clicking any other control, or the page body, and possibly on Tab into the input too. If Tab works but a click doesn't, this explanation is wrong or incomplete (see the hand checks).
- **Why the other combinations are fine:** Chrome doesn't derive off-screen from `pointer-events` (Narrator in Chrome followed the click in #72). NVDA and JAWS use IAccessible2 in Firefox and follow focus events without checking an off-screen state.
- **The `mousedown` handler is probably not the cause.** Script focus raises the same UIA event, and the handler behaves fine everywhere else. A small chance remains that Narrator mishandles a focus change that happens while the mouse button is still down, in Firefox only.

## Candidate fixes, most likely first

1. **Remove `pointer-events: none` from the hidden textarea.** The textarea is 1×1 px and invisible; a press that lands on it is already let through by `onMouseDown` (`if (event.target === textarea) return;`) and focuses it natively. If keeping clicks off it matters, move the textarea under the drawn contents in stacking order (for example `z-index: -1` inside a positioned element, or put it behind `contents`) rather than using `pointer-events`. Check that the change doesn't bring back any reason it was added (the git history of `create-input.ts` may say why).
2. **If 1 doesn't fix it, rule out the click timing.** Keep `preventDefault()` on `mousedown` (so the browser doesn't move focus to the body), but call `textarea.focus()` again on `mouseup` or `click`, or move the call there. Calling `focus()` on the already focused element fires no event, so this is cheap to try.
3. **If neither fixes it, it is a Firefox UIA bug.** Confirm with `accessibility.uia.enable = 0` (Narrator then uses the IAccessible2-to-UIA proxy) and file a reduced test case in Bugzilla under Core :: Disability Access APIs, blocking [Bug 762769](https://bugzilla.mozilla.org/show_bug.cgi?id=762769). Nothing the input can reasonably do then; document it as a known issue.
4. **Not a fix:** telling users to press Narrator + Space or move Narrator's cursor by hand. That is the current workaround, not acceptable for K-12 users.

## Steps to verify by hand

Use the rough screen reader lab (`/input/screen-reader-lab`, from the branch of [#81](https://github.com/PullJosh/math-libraries/issues/81)) on the Windows PC. Record the Firefox and Windows versions this time.

1. **Which path Narrator uses.** In Firefox, open `about:config` and note `accessibility.uia.enable` (expect `2`, meaning native UIA unless NVDA or JAWS is running). Quit NVDA and JAWS completely first; if either is running, Firefox turns UIA off.
2. **Reproduce, and widen.** With Narrator on: click a radio button in the method switch, then click the input, then type `a`. Note what Narrator says and whether `a` appears. Repeat starting from (a) a click on plain page text, (b) Tab into the input from the method switch with no mouse, (c) a click on the input with no prior click. This tells whether it is click-only and whether the radio button matters.
3. **Is the textarea off-screen?** Open DevTools (F12) → Accessibility panel, pick the textarea (the element with `data-math-input-focus`) and read its States. If the cause is right, `offscreen` is listed. Optionally confirm with Accessibility Insights for Windows or `inspect.exe` from the Windows SDK: `IsOffscreen` should read `true` while the textarea has focus, and `AccEvent.exe` should show an `AutomationFocusChanged` event on it when clicked.
4. **Test the fix live.** In DevTools → Inspector, select the textarea and change `pointer-events: none` to `pointer-events: auto` in its inline style (no reload). Check step 3 again (`offscreen` should be gone), then redo step 2. If Narrator now follows the click and typing works, fix 1 is confirmed.
5. **If step 4 doesn't fix it,** set `accessibility.uia.enable` to `0`, restart Firefox, and redo step 2. Fixed with `0` but not with `2` means a Firefox native-UIA bug (fix 3). Broken either way means look at the click timing (fix 2): in the DevTools console, run `document.querySelector("[data-math-input]").addEventListener("click", () => document.querySelector("[data-math-input-focus]").focus())`, then redo step 2.
6. **Regression checks after any fix,** in Narrator with Chrome, NVDA with Firefox, and JAWS with Firefox: clicking into the input still lands Narrator/NVDA/JAWS in it, a click on the input doesn't select text or move focus to the body, and copy, cut and paste still work (ADR 0013's reasons for the textarea).

## Sources

- Microsoft Support: [Narrator chapter 3, Using scan mode](https://support.microsoft.com/en-us/windows/chapter-3-using-scan-mode-7b2af804-5a2f-90fd-b0e0-672f7cbbf2da); [Narrator chapter 7, Customizing Narrator](https://support.microsoft.com/en-us/windows/chapter-7-customizing-narrator-ce950246-c915-0d44-9be6-fb474387a285)
- Microsoft Learn: [Automation Element Property Identifiers](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-automation-element-propids) (`IsOffscreen`, `HasKeyboardFocus`)
- Mozilla release notes: [Firefox 143](https://www.firefox.com/en-US/firefox/143.0/releasenotes/), [Firefox 145](https://www.firefox.com/en-US/firefox/145.0/releasenotes/); [intent to ship: Windows UI Automation](https://www.mail-archive.com/dev-platform@mozilla.org/msg01578.html)
- Mozilla bugs: [762769 (UIA meta)](https://bugzilla.mozilla.org/show_bug.cgi?id=762769), [1886618 (UIA focus events)](https://bugzilla.mozilla.org/show_bug.cgi?id=1886618), [1956415 (UIA off with JAWS/NVDA)](https://bugzilla.mozilla.org/show_bug.cgi?id=1956415), [1972253 (UIA IsOffscreen)](https://bugzilla.mozilla.org/show_bug.cgi?id=1972253), [2034113 (UIA event problems)](https://bugzilla.mozilla.org/show_bug.cgi?id=2034113)
- Gecko source (`main`): [`accessible/ipc/RemoteAccessible.cpp`](https://github.com/mozilla-firefox/firefox/blob/main/accessible/ipc/RemoteAccessible.cpp) (`State()`), [`accessible/generic/LocalAccessible.cpp`](https://github.com/mozilla-firefox/firefox/blob/main/accessible/generic/LocalAccessible.cpp) (viewport cache), [`layout/painting/nsDisplayList.cpp`](https://github.com/mozilla-firefox/firefox/blob/main/layout/painting/nsDisplayList.cpp) (`IsFrameReceivingPointerEvents`, `nsDisplayOpacity::HitTest`), [`accessible/windows/uia/uiaRawElmProvider.cpp`](https://github.com/mozilla-firefox/firefox/blob/main/accessible/windows/uia/uiaRawElmProvider.cpp) (focus event, `IsOffscreen`)
- No comparable report was found from CodeMirror, Monaco or Google Docs about Narrator in Firefox missing a click into a hidden textarea. CodeMirror 5 hides its textarea in a small `overflow: hidden` wrapper instead ([Marijn Haverbeke, Faking an editable control in browser JavaScript](https://marijnhaverbeke.nl/blog/browser-input-reading.html)). By the same Gecko logic, a textarea clipped to nothing would also fall out of the viewport cache, so any replacement for `pointer-events: none` must leave at least part of the textarea's box hit-testable inside the viewport.
