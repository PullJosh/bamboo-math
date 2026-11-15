# What screen readers say on their own in a textarea whose keys the page handles

Research for [#65](https://github.com/PullJosh/math-libraries/issues/65), feeding [#73](https://github.com/PullJosh/math-libraries/issues/73) ("Decide: what the hidden textarea holds and how announcements are delivered"). Throwaway branch, never merged.

## The setup being asked about

From `packages/input/src/dom/create-input.ts` and ADR 0013:

- Focus sits on a hidden `<textarea aria-roledescription="math input">` with an optional `aria-label`. The drawn math is `aria-hidden`.
- The textarea always holds the placeholder `"_"`, fully selected (`setSelectionRange(0, 1)`). It's put back on `focus`, `input` and every `selectionchange` while focused.
- `keydown` calls `preventDefault()` **only when a key handler takes the press**. Unhandled keys reach the textarea; if they change it, the `input`/`selectionchange` listeners put `"_"` back and reselect it.

So for a handled key the textarea's value and selection never change. For an unhandled key they change for a moment and then snap back.

## Short answer

Screen readers get their echo in two different ways, and that decides everything:

| Screen reader        | Typed-character echo comes from                                 | Fires for a handled (prevented) key? |
| -------------------- | --------------------------------------------------------------- | ------------------------------------ |
| NVDA (Windows)       | The keystroke (`WM_CHAR` hook, or `ToUnicodeEx`)                | **Yes** (confirmed in source)        |
| JAWS (Windows)       | Unknown (closed source); probably the keystroke like NVDA       | Probably yes; **verify by hand**     |
| VoiceOver (macOS)    | Probably the browser's accessibility "text edited" notification | Probably **no**; **verify by hand**  |
| ChromeVox (ChromeOS) | Diffing the field's value and selection on accessibility events | **No** (confirmed in source)         |

And after arrow, Backspace, Delete and Shift+Arrow keys whose effect the page cancelled:

| Key                      | NVDA (confirmed in source)                                                                          | ChromeVox (confirmed in source) | JAWS / VoiceOver |
| ------------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------- |
| Left/Right, Home/End     | Waits up to 100 ms for the caret, then reads the character at the caret **whether or not it moved** | Silent                          | Verify by hand   |
| Up/Down, PageUp/PageDown | Same, reads the line at the caret                                                                   | Silent                          | Verify by hand   |
| Ctrl+Left/Right          | Same, reads the word at the caret                                                                   | Silent                          | Verify by hand   |
| Backspace                | Silent if the caret didn't move                                                                     | Silent                          | Verify by hand   |
| Delete                   | Reads the character at the caret regardless                                                         | Silent                          | Verify by hand   |
| Shift+Arrow etc.         | Silent if the selection didn't change                                                               | Silent                          | Verify by hand   |
| Enter                    | Silent if the caret didn't move                                                                     | Silent                          | Verify by hand   |

Nothing on the page can turn the echo off. It's a user setting in every screen reader. What the page controls is what the textarea holds, so what a screen reader reads "on its own" is whatever is at the textarea's caret. With today's `"_"` that's meaningless filler ("line" or "blank" in NVDA), which will be spoken alongside, and possibly before, our announcement.

## NVDA (confirmed from source)

### Typed-character echo ignores `preventDefault`

- NVDA injects a `WH_GETMESSAGE` hook into the browser and reports every `WM_CHAR` message as a typed character ([`nvdaHelper/remote/typedCharacter.cpp`](https://github.com/nvaccess/nvda/blob/master/nvdaHelper/remote/typedCharacter.cpp)). Where it can't inject, it derives the character from the key itself with `ToUnicodeEx` ([`keyboardHandler.py`, `internal_keyDownEvent` and `shouldUseToUnicodeEx`](https://github.com/nvaccess/nvda/blob/master/source/keyboardHandler.py)).
- Chrome's UI thread calls `::TranslateMessage` (which produces `WM_CHAR`) on every message before dispatching it ([`base/message_loop/message_pump_win.cc`](https://chromium.googlesource.com/chromium/src/+/main/base/message_loop/message_pump_win.cc)). The page's `keydown` runs later, in the renderer process. **Inferred from those two facts:** `WM_CHAR` exists before the page can cancel anything, so the echo fires for prevented keys. (Firefox wasn't checked.)
- The echo is `speech.speakTypedCharacters` → `speakSpelling(ch)` ([`speech/speech.py`](https://github.com/nvaccess/nvda/blob/master/source/speech/speech.py)). It is suppressed only when:
  - the user's **Speak typed characters** setting says so. Default is **"Only in edit controls"** (`speakTypedCharacters = integer(default=1)` in [`config/configSpec.py`](https://github.com/nvaccess/nvda/blob/master/source/config/configSpec.py); options in [`configFlags.py`](https://github.com/nvaccess/nvda/blob/master/source/config/configFlags.py) and the [User Guide](https://download.nvaccess.org/documentation/userGuide.html#KeyboardSettingsSpeakTypedCharacters)). "Edit control" means role editable text/document/terminal, or the EDITABLE state, and not READONLY (`isFocusEditable`). A `<textarea>` always counts.
  - the focus is "protected", i.e. a password field (`api.isTypingProtected`). Then NVDA says "star" instead.
  - the character is a control character (Backspace's `\b`, Enter's `\r`), so those are never echoed.
- Word echo (`speakTypedWords`) defaults to **off**.
- NVDA's name for `^` is **"caret"** and for `_` is **"line"** ([`locale/en/symbols.dic`](https://github.com/nvaccess/nvda/blob/master/source/locale/en/symbols.dic), both at level "most"). Spelling a single character always uses the name, so typing `^` echoes "caret".
- `speechInterruptForCharacters` defaults to true, so each typed character cuts off whatever NVDA was saying, including our previous announcement.

### Caret keys read the textarea, moved or not

In focus mode (entered automatically when a textarea gets focus, [User Guide: Automatic focus mode for focus changes](https://download.nvaccess.org/documentation/userGuide.html#BrowseModeSettingsAutoPassThroughOnFocusChange)), Chrome's textarea gets `EditableTextWithAutoSelectDetection` ([`NVDAObjects/IAccessible/__init__.py`](https://github.com/nvaccess/nvda/blob/master/source/NVDAObjects/IAccessible/__init__.py), `findOverlayClasses`). Its key scripts are in [`source/editableText.py`](https://github.com/nvaccess/nvda/blob/master/source/editableText.py):

- **Arrows, Home/End, PageUp/Down, Ctrl+arrows** → `_caretMovementScriptHelper`: send the key, wait up to `caretMoveTimeoutMs` (default **100 ms**) for the caret to move, then call `_caretScriptPostMovedHelper`, which speaks the character/word/line at the caret **unconditionally**. If the caret didn't move, NVDA reads the unchanged position.
- **Backspace** → `_backspaceScriptHelper`: if the caret didn't move, it returns **without speaking**.
- **Delete** → `_deleteScriptHelper`: "We'll try waiting for the caret to move, but we don't care if it doesn't", then speaks the character at the caret.
- **Enter** → `script_caret_newLine`: silent if the caret didn't move.
- **Shift+Arrow etc.**: selection changes are reported from caret events (`event_caret` → `detectPossibleSelectionChange` → `speakSelectionChange`). No change, no event, no speech. When a selection does change, `speakSelectionChange` says "selected"/"unselected" plus the text.

**What that means for us (inferred):**

- With `"_"` selected, NVDA's caret in Chrome is presumably at the selection's end (offset 1, past the last character), so Left/Right would read **"blank"**. Up/Down reads the line `"_"`, and at the default punctuation level ("some") that's either "blank" or nothing. **Verify by hand.**
- If the page instead puts its own text in the textarea and moves the textarea's caret within 100 ms of the key, NVDA reads that text exactly as for a real field. Monaco/VS Code depend on this: their accessibility guide asks for NVDA 2017.3+ because it "increases NVDA's timeout for receiving a caret move event from 30ms to 100ms" ([Monaco Editor Accessibility Guide](https://github.com/microsoft/monaco-editor/wiki/Monaco-Editor-Accessibility-Guide)). VS Code's hidden textarea holds a page of the real document plus its selection ([`textAreaEditContext.ts`](https://github.com/microsoft/vscode/blob/main/src/vs/editor/browser/controller/editContext/textArea/textAreaEditContext.ts), [`textAreaEditContextState.ts`](https://github.com/microsoft/vscode/blob/main/src/vs/editor/browser/controller/editContext/textArea/textAreaEditContextState.ts)).
- **Unhandled keys are a hazard.** If a key isn't prevented, the browser edits the textarea, and the snap-back to `"_"` is itself a value and selection change. NVDA may read it, e.g. "line selected".

### Escape hatch seen in NVDA's code (not recommended)

NVDA drops the EDITABLE state when Chrome exposes the object attribute `goog-editable="false"` (from `aria-goog-editable`, added for Google Slides in [nvaccess/nvda#8964](https://github.com/nvaccess/nvda/pull/8964); see `_get_states` in [`ia2Web.py`](https://github.com/nvaccess/nvda/blob/master/source/NVDAObjects/IAccessible/ia2Web.py)). That alone wouldn't stop the echo, because `isFocusEditable` also accepts the editable-text _role_ that a textarea has. Changing the textarea's role is forbidden by ARIA in HTML ("No `role` other than `textbox`", [ARIA in HTML](https://www.w3.org/TR/html-aria/)). It would also only help under the default setting, never for users who chose "Always". Not a real option.

## ChromeVox (confirmed from source)

ChromeVox has no keystroke echo for text fields. Everything comes from the field's state on accessibility events (`focus`, `textChanged`, `textSelectionChanged`, `valueInTextFieldChanged`), in [`text_edit_handler.ts`](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/resources/chromeos/accessibility/chromevox/mv3/background/editing/text_edit_handler.ts) and [`editable_text.ts`](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/resources/chromeos/accessibility/chromevox/mv3/background/editing/editable_text.ts):

- `onUpdate` builds a new value/selection and calls `changed`. `shouldDescribeChange` returns **false when value, start and end are all unchanged**, so a prevented key produces **no speech at all**.
- When only the selection changes, `describeSelectionChanged` speaks the character crossed (or "end of text"), the new line, or the text plus "selected" / "added to selection" / "removed from selection".
- When the value changes, `describeTextChanged` speaks inserted or deleted text according to the typing-echo setting (characters / words / both / none, default characters: [`typing_echo.ts`](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/resources/chromeos/accessibility/chromevox/mv3/background/editing/typing_echo.ts)).

**Inferred:** with today's textarea, ChromeVox stays silent after every handled key, so our announcement is the only speech. If the textarea mirrored real text and selection, ChromeVox would read those changes itself, and they could duplicate our announcement. The snap-back after an unhandled key would be spoken ("_ selected" or similar).

## VoiceOver on macOS (partly confirmed, mostly inferred)

- Apple documents the settings only: "typing echo" (Characters, Words, Characters and Words, Nothing) in the Verbosity rotor (VO-V) or VoiceOver Utility › Verbosity › Text, plus "When moving the cursor" (speak text the cursor passes / to the right of the cursor) and "When deleting text" ([Hear what you type](https://support.apple.com/guide/voiceover/hear-what-you-type-mchlp2708/mac), [Text tab](https://support.apple.com/guide/voiceover/text-tab-cpvouverbtext/mac)). Apple doesn't say where the echo comes from.
- Chrome on Mac tells VoiceOver about edits by posting `AXValueChanged` with `AXTextStateChangeTypeEdit`, the inserted/deleted text and `AXTextEditTypeTyping` (one character) or `Insert`. Caret moves get `AXSelectedTextChanged` with change type selection-move, edit or unknown ([`browser_accessibility_manager_mac.mm`](https://chromium.googlesource.com/chromium/src/+/main/ui/accessibility/platform/browser_accessibility_manager_mac.mm), `GetUserInfoForValueChangedNotification` and `GetUserInfoForSelectedTextChangedNotification`). A comment there says the edit type "prevents a bug where VoiceOver repeats placeholder information in text inputs while the user is typing". In other words, VoiceOver's typing speech follows these notifications.
- Bug reports where VoiceOver's typing echo vanished because the editor or browser didn't produce the usual edit (CKEditor in Safari, which takes over `beforeinput`: [ckeditor5#15436](https://github.com/ckeditor/ckeditor5/issues/15436); VS Code / Electron: [vscode#338956](https://github.com/microsoft/vscode/issues/338956)) fit the same picture. None of them has a confirmed root cause.

**Inferred, verify by hand:** when the page prevents a key and the textarea doesn't change, Chrome posts nothing, so VoiceOver says **nothing**. No typing echo, no "deleting", nothing after arrows. If the textarea's value or selection does change, VoiceOver speaks it per the settings above. Safari (WebKit) wasn't checked in source.

Caveat: with arrow-key Quick Nav on (VO-Shift-Q, or Left+Right together), VoiceOver uses the arrow keys itself and the page never sees them ([Quick Nav](https://support.apple.com/guide/voiceover/quick-nav-vo27943/mac)).

## JAWS (not confirmed; closed source)

- Freedom Scientific documents only the **Typing Echo** setting (None / Characters / Words / Characters and Words, Insert+2 to cycle, in Settings Center) ([Changing Settings in JAWS](https://doccenter.freedomscientific.com/doccenter/doccenter/rs11f929e9c511/2015-02-10_teacherstrainers-l3/02_ChangingSettingsInJAWS.htm)). Nothing says whether it's driven by keystrokes or by text changes.
- Arrow keys run the default scripts `SayNextCharacter` / `SayPriorCharacter`, which read the character the cursor lands on with `SayCharacter` (secondary source: [Alternate System JAWS scripting manual](http://www.alternate-system.com/jaws/manuel.htm); the script names also appear in [third-party scripts](https://github.com/munawarb/JAWS-PuTTY-Scripts/blob/master/putty.JSS)). **Inferred:** like NVDA, JAWS reads whatever sits at the textarea's caret after an arrow, moved or not.
- Related: a Freedom Scientific tracker issue says that in Chrome/Edge read-only fields, JAWS and NVDA don't read characters on arrows because there's no real caret ([FreedomScientific/standards-support#798](https://github.com/FreedomScientific/standards-support/issues/798)). That suggests JAWS depends on the browser's caret, so the textarea's contents matter.
- **Expected but unverified:** JAWS echoes typed characters for prevented keys, as NVDA does (Windows screen readers traditionally hook the keyboard).

## `role`, `aria-roledescription` and the value

- **`aria-roledescription`** only changes how the role is _named_ ("math input" instead of "edit"/"text area"). WAI-ARIA 1.2 says ATs "SHOULD NOT change other functionality based on the role of an element that has a value for `aria-roledescription`", and authors should limit it to "providing a more specific description of a widget" ([WAI-ARIA 1.2 §aria-roledescription](https://www.w3.org/TR/wai-aria-1.2/#aria-roledescription)). It doesn't affect echo or caret reading. In NVDA, echo depends on role or editable state, not the description.
- **`role`**: ARIA in HTML says a `textarea` takes "No `role` other than `textbox`" ([ARIA in HTML](https://www.w3.org/TR/html-aria/)). Any other role would break the rule, and in Chromium the node most likely stays editable anyway. ChromeVox's `TextEditHandler.createForNode` and NVDA's class choice both key off the editable state. Not a lever.
- **The value** is the real lever. Every screen reader that reads "on its own" reads the textarea's text at its caret or selection: NVDA and probably JAWS after caret keys, ChromeVox and VoiceOver when value or selection change. On focus they also read the value (typically the selected text with "selected"). So:
  - **Keep it static (today):** ChromeVox and (probably) VoiceOver stay silent, and our announcements are the only speech. NVDA (and probably JAWS) still add the echo for typed characters plus junk ("blank"/"line") after caret keys and Delete. Unhandled keys trigger snap-back speech.
  - **Mirror speech text into it** (Monaco-style: put a spoken form of the content in the textarea and move its caret/selection to match): all four would read it natively and in their own way (with the user's verbosity and braille). But every screen reader would speak it **in addition** to any live-region announcement, and characters like `^` get the screen reader's names ("caret"), not ours.
  - **Static but meaningful** (e.g. an empty or space value): changes what NVDA says after caret keys ("blank" either way, probably). It has to stay compatible with ADR 0013's Safari copy/cut requirement.

## What must be verified by hand

For each of NVDA + Chrome, NVDA + Firefox, JAWS + Chrome, VoiceOver + Safari, VoiceOver + Chrome and ChromeVox, with default settings, in the playground:

1. Type `a`, `2`, `^`, `/`, space: is each echoed? With what name (`^` → "caret"? "circumflex"?)?
2. Left/Right/Home/End with handled moves: what's said ("blank", "line", "underscore", nothing)? Is there a delay (NVDA's 100 ms wait)? Does our live-region announcement get cut off or queued behind it?
3. Up/Down, Ctrl+Left/Right: same.
4. Backspace and Delete: NVDA should be silent on Backspace and read the caret character on Delete. Check JAWS and VoiceOver ("deleting"?).
5. Shift+Arrow with a handled selection change: anything from the screen reader itself?
6. Focus the input with Tab: what's read for the value (`"_"` selected: "line selected"? "underscore"?), and where does `aria-roledescription` land?
7. A key the input doesn't handle (e.g. a letter it rejects, or an arrow at the edge): is the snap-back to `"_"` spoken?
8. JAWS specifically: does typing echo fire when the textarea doesn't change? Does it read after arrows when the caret didn't move?
9. VoiceOver specifically: confirm silence for prevented keys. Check with Quick Nav off.
10. Repeat 1–2 with "Speak typed characters: Always" (NVDA) and typing echo off, to see the range users may have.
