# Which keys reach the page while a screen reader is in typing mode

Research for [#69](https://github.com/PullJosh/math-libraries/issues/69) (map [#64](https://github.com/PullJosh/math-libraries/issues/64)). Gathered 2026-10-11. Throwaway branch, never merged.

**Question.** With a textarea focused, which key combinations reach the page under NVDA (focus mode), JAWS (forms mode), VoiceOver on macOS and ChromeVox? Which combinations are taken by screen readers, browsers and OSes? What did Desmos, MathLive and MathCAT choose, and how does each screen reader pass one key through?

Labels used below:

- **[Confirmed]** stated in the cited primary source (or, for NVDA, read in its source code).
- **[Inference]** reasoned from sources but not stated anywhere. Check it by hand (see the last section).

## Short answer

1. **In typing mode, a screen reader takes only keys that use its own modifier, plus a few special keys.** Everything else goes to the page.
   - **NVDA:** the NVDA key (Insert, Numpad Insert, and optionally Caps Lock). Also, in the desktop layout, the **numpad keys by themselves** (review cursor, mouse clicks), **Escape** (it goes back to browse mode), Ctrl (stops speech) and Shift (pauses speech). [Confirmed]
   - **JAWS:** the Insert / Caps Lock combinations, the **numpad** (Num Pad Plus leaves forms mode and is the PC cursor key), and Ctrl (interrupts speech). [Confirmed for the key list; which keys JAWS still takes inside forms mode is Inference.]
   - **VoiceOver on macOS:** anything with **Control+Option** or **Caps Lock** (the VO modifier). [Confirmed]
   - **ChromeVox:** anything with **Search/Launcher**, plus Ctrl (stops speech). [Confirmed]
2. **The big cross-platform trap is Ctrl+Alt+arrows.** Desmos and MathLive both use it for "speak" commands. On a Mac it becomes **Control+Option+arrows, which are VoiceOver's own navigation commands**. On ChromeOS, Ctrl+Alt+Up/Down is a system shortcut (top or bottom of page) and Ctrl+Alt+arrows pans the full-screen magnifier. On Windows it works well with NVDA and JAWS. [Confirmed for each binding; that VoiceOver therefore swallows the Desmos/MathLive Mac keys is Inference, but an easy one.]
3. **Best candidate family: Alt+Shift+letter on Windows and ChromeOS, Option+Shift+letter on macOS.** No screen reader binds it. The browsers and ChromeOS take only a few letters: **A, B, I, L, M, N, S and T**. On a Mac, Option+Shift+letter types a symbol, so match `event.code` and call `preventDefault`. [Inference built on confirmed binding lists.]
4. **Never use Escape for a review command, and never use it to leave a review sub-mode.** In automatic focus mode, NVDA takes Escape to go back to browse mode, so the page never sees it. [Confirmed in NVDA's source]
5. **A MathCAT-style modal "explore" sub-mode is a good fit for structural navigation.** One chord (from point 3) enters it. Inside it, plain arrows, Space, Enter and digits are free, because all four screen readers pass unmodified keys through in typing mode. Leave it with the same chord, or with Enter or Tab, but not Escape. [Inference]
6. **Passing one key through:**
   - **NVDA:** NVDA+F2, then the key. [Confirmed]
   - **JAWS:** Insert+3 (number row). On the laptop layout, Caps Lock+3. [Confirmed]
   - **VoiceOver:** VO-Tab (Control+Option+Tab), then the key. [Confirmed]
   - **ChromeVox:** Search+Shift+Escape, then the key. [Confirmed]

## What each screen reader takes in typing mode

### NVDA (focus mode)

- Focus mode: "almost all keys are passed to the control". NVDA turns focus mode on by itself when you tab to or click an edit field. NVDA+Space toggles focus mode and browse mode. Escape "switches back to browse mode if focus mode was previously switched to automatically". [Confirmed, user guide and key commands]
- **How the code works** [Confirmed, `source/scriptHandler.py`]: while focus mode is on (`passThrough`), NVDA skips every browse-mode document script unless the script is flagged `ignoreTreeInterceptorPassThrough`. In `browseMode.py`, only two scripts carry that flag:
  - Escape (`disablePassThrough`), which sends the key on to the page only when focus mode was forced on, or when the focus is in a role on an ignore list (ARIA menus).
  - The elements list (NVDA+F7).

  So the following browse-mode bindings **do not fire in focus mode**: single-letter navigation, comma, and the table commands **Ctrl+Alt+arrows / Home / End / PageUp / PageDown** (defined in `documentBase.py` on documents that support table navigation).

- **Global commands always fire**, whatever the mode [Confirmed, key commands]:
  - Every **NVDA+…** command. For example: NVDA+↓ (say all), NVDA+↑ (read current line), NVDA+Shift+↑ (read selection), NVDA+Tab (report focus), NVDA+F2, NVDA+Alt+M (interact with math), NVDA+Alt+arrows (magnifier panning), NVDA+Shift+=/- (magnifier zoom).
  - **Ctrl** (stop speech) and **Shift** (pause speech). These fire on the modifier alone, and the combination still reaches the page.
  - **Desktop layout:** numpad 1–9 and Shift+numpad (review cursor), numpadPlus (say all with review), numpadDivide and numpadMultiply (mouse clicks).
  - Control+Alt+N (start NVDA).
- Modifier keys: Insert and Numpad Insert by default, and Caps Lock if the user turns it on. [Confirmed]

### JAWS (forms mode)

Source: Freedom Scientific's keystroke list (`Keystrokes.txt`).

- Forms mode: Enter turns it on, **Num Pad Plus** turns it off. Num Pad Plus is also the "PC Cursor" key. [Confirmed]
- Global keys that do not use Insert [Confirmed in the list; whether each one still fires in forms mode is Inference]:
  - Ctrl (interrupt speech).
  - **Alt+Ctrl+arrows** (cells in a table).
  - **Windows+Alt+arrows** (table rows and columns).
  - Alt+Ctrl+PageUp/PageDown (voice rate).
  - Ctrl+Windows+K/J/L, Ctrl+Shift+K, Ctrl+Shift+[ and ].
  - Many numpad keys (Num Pad 5, Num Pad Minus, Num Pad Slash/Star).
- Insert or Caps Lock combinations, including layered ones (Insert+Space, then a letter): Insert+↓ say all, Insert+↑ say line, Insert+Shift+↓ say selected text, Insert+T title, Insert+F1 help, Insert+H hot key help, **Insert+3 pass key through**. [Confirmed]
- [Inference] In forms mode, JAWS gives letters and arrows to the field and keeps its Insert, Caps Lock and numpad commands. Desmos's Windows "speak" keys (Ctrl+Alt+arrows) are designed for exactly this setup, which suggests Alt+Ctrl+arrows reaches the page when the caret is not in a table. Check by hand. Also check whether Escape leaves forms mode in your JAWS configuration (secondary sources disagree).

### VoiceOver on macOS

- The VO modifier is "Control and Option together or just press Caps Lock". [Confirmed]
- All VO commands are taken, including in text fields [Confirmed bindings]:
  - VO-A (read the VoiceOver cursor), VO-L (line), VO-W (word), VO-C (character), VO-S (sentence), VO-P (paragraph).
  - **VO-arrows** (move the VoiceOver cursor and read next or previous line or word), VO-Home and VO-End, VO-Shift-arrows, VO-Command-PageUp/PageDown.
  - VO-K (keyboard help), VO-H (help menu), VO-Fn-F3 and VO-Fn-F4 (where am I in text), **VO-Tab (pass the next keystroke through)**.
- Quick Nav: VO-Q toggles single-key Quick Nav and VO-Shift-Q toggles arrow-key Quick Nav. [Confirmed] Apple's guide doesn't say whether Quick Nav is suspended in a text field. [Unconfirmed, check by hand]
- macOS also takes [Confirmed, Mac shortcuts page]:
  - Control+Up and Control+Down (Mission Control and app windows).
  - Control+Option+Space (next input source).
  - Control+Option+Command+8, comma and period (invert colours, contrast).
  - Control+Command+Space (Character Viewer).
  - Option+Command+F5 (Accessibility Shortcuts panel).
  - Command+F5 (VoiceOver on or off; from the VO general commands page).
  - Fn/Globe+letter, Control+F2 to F8.
  - Option+arrow keys are the standard word-by-word caret moves. MathLive binds them that way too.

### ChromeVox

- The ChromeVox modifier is Search or Launcher. [Confirmed]
  - Ctrl stops speech. Search+R reads from the current location. Search+E and Search+F move to the next edit field or form field. Search+S selects text.
  - **Search+Shift+Esc ignores the next key press.**
- ChromeOS also takes [Confirmed, Chromebook shortcuts page]:
  - **Ctrl+Alt+Up/Down** (top or bottom of page). **Ctrl+Alt+arrows** in the full-screen magnifier. Ctrl+Alt+Z (ChromeVox on or off). Ctrl+Alt+comma and period (switch user).
  - **Alt+Shift + S, N, M, T, A, L, B, Backspace.**
  - Ctrl+Shift + N, T, W, Tab, Q, V, Z, Space, +, -, 0, I, B.
  - Search+letter (lock, clipboard, emoji, desks) and Search+arrows (Home, End, PageUp, PageDown).

## Browser and OS keys to avoid

| Keys                                          | Taken by                                                                                                                                 | Status                                    |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Alt+F, Alt+E, Alt+D (Win)                     | Chrome and Edge menus and the address bar                                                                                                | Confirmed                                 |
| Alt+letter for other menu letters (Win)       | Firefox menu bar (File, Edit, View and so on)                                                                                            | Inference (Mozilla page did not load)     |
| Alt+Shift+T, I, A, N (Chrome); B, I, T (Edge) | Toolbar, feedback, inactive dialogs, split view, favourites                                                                              | Confirmed                                 |
| Alt+Shift+letter (Firefox, Win)               | Activates the page's own `accesskey`s, so it conflicts only if the page defines them                                                     | Confirmed (MDN)                           |
| Alt+Shift alone (Win)                         | Switches keyboard layout when more than one is installed. It fires on release, so the chord with a letter should still reach the page    | Inference                                 |
| Ctrl+Shift+letter                             | Many: Chrome/Edge B, D, E, G, I, J, K, L, M, N, O, P, R, T, U (Read Aloud), V, W, Y, Delete, Tab                                         | Confirmed                                 |
| Ctrl+Alt+letter (Win)                         | Ctrl+Alt is the same as AltGr on Windows, so on many non-US layouts it types characters (for example € and @)                            | Inference (well known; no source fetched) |
| Ctrl+Alt+arrows (Win)                         | Some Intel graphics drivers rotate the screen with it                                                                                    | Inference, check on school hardware       |
| F1–F12                                        | F1 help, F3 find, F5 reload, F6 focus cycle, F7 caret browsing, F10, F11 full screen, F12 devtools. Mac F-keys are media keys by default | Confirmed (Chrome)                        |
| Command+Option+letter (Mac)                   | Chrome: B, I, J, U, P, F, N, arrows                                                                                                      | Confirmed                                 |
| Option+letter (Mac)                           | Types special characters (π, √, ∂ …). MathLive uses some of these deliberately to insert symbols                                         | Inference / MathLive source               |

## What Desmos, MathLive and MathCAT chose

**Desmos** (official shortcut guides, Windows and Mac `.docx`) [Confirmed]:

| Command                   | Windows             | Mac                 |
| ------------------------- | ------------------- | ------------------- |
| Speak parent block        | Ctrl+Alt+↑          | Ctrl+Option+↑       |
| Speak focused block       | Ctrl+Alt+↓          | Ctrl+Option+↓       |
| Speak left or right block | Ctrl+Alt+← / →      | Ctrl+Option+← / →   |
| Speak selection           | Ctrl+Alt+Shift+↓    | Ctrl+Option+Shift+↓ |
| Speak answer              | Ctrl+Alt+=          | Ctrl+Option+Shift+→ |
| Shortcut help             | Ctrl+/              | Command+/           |
| Audio trace               | Alt+T (then H etc.) | Option+T            |
| Focus expression list     | Ctrl+Alt+E          | Ctrl+Command+E      |
| Braille typing on/off     | Alt+6               | Ctrl+6              |
| Switch to Nemeth / UEB    | Alt+N / Alt+U       | Ctrl+N (Nemeth)     |

The Mac speak keys are VoiceOver's own VO-arrow commands. Desmos's help also tells JAWS users to press Insert+3 before a Desmos command when the two conflict (seen in a search snippet from the Desmos help centre; the page itself returned 403).

**MathLive** (`src/editor/keybindings-definitions.ts`) [Confirmed]:

- `alt+ctrl+[ArrowUp]` speaks all, and `alt+ctrl+[ArrowDown]` speaks the selection, on every platform. On a Mac that's Control+Option+↑/↓, which is VoiceOver's VO-↑/↓.
- `alt+[Space]` opens the context menu, `alt+shift+[Space]` shows the virtual keyboard and `shift+alt+k` toggles the keystroke caption.
- `alt+p`, `alt+v` and others insert symbols.

**MathCAT** (nav-commands doc and NVDA key commands) [Confirmed]:

- NVDA+Alt+M (or Enter or Space on the math in browse mode) starts a **separate navigation mode**. Inside it the keys are unmodified or lightly modified:
  - Arrows move or zoom. Shift+arrows read or change the navigation mode. Ctrl+Shift+arrows describe.
  - Ctrl+arrows or Ctrl+Alt+arrows move by table cell or digit.
  - Enter is "where am I" and Ctrl+Enter is global where-am-I.
  - Space reads the current item, Shift+Space toggles read or describe, and Ctrl+Space reads the current cell.
  - Home and End go to the start or end. Backspace goes back to the last position.
  - Digits jump to placemarkers, Ctrl+digit sets one, Shift+digit reads one.
  - Ctrl+C copies.
  - Escape leaves.
- The lesson: a modal sub-mode frees the whole plain keyboard for review. MathCAT runs inside NVDA or JAWS, so it can use Escape. A web page can't count on Escape under NVDA.

## Candidate keys for the review commands

Verdicts: ✅ reaches the page by default · ⚠️ reaches the page but clashes with something (see note) · ❌ taken before the page sees it. "Win" means Windows with Chrome, Edge or Firefox.

| #   | Candidate                                                                                  | NVDA (Win)                                               | JAWS (Win)                       | VoiceOver (Mac)                                      | ChromeVox (ChromeOS)                      | Notes                                                                                                         |
| --- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------- | -------------------------------- | ---------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1   | **Alt+Shift+letter** (Mac: Option+Shift+letter); letters other than A, B, I, L, M, N, S, T | ✅ [Inf]                                                 | ✅ [Inf]                         | ✅ [Inf] (not VO; types a symbol, so preventDefault) | ✅ [Inf]                                  | **Recommended family.** Match on `event.code`. Firefox `accesskey` clash only if the page defines accesskeys. |
| 2   | Ctrl+Alt+arrows (Desmos/MathLive style; Mac: Ctrl+Option+arrows)                           | ✅ [Conf by source: table nav is browse-mode only]       | ⚠️ [Inf] table nav binding       | ❌ VO-arrows [Conf binding]                          | ❌ Up/Down page top/bottom; magnifier pan | Fine on Windows only. A Mac version would need a different modifier.                                          |
| 3   | Alt+Shift+arrows (Mac: Option+Shift+arrows)                                                | ✅ [Inf]                                                 | ✅ [Inf]                         | ⚠️ standard extend-selection-by-word                 | ✅ [Inf]                                  | Clashes with text-editing habits on Mac (MathLive binds it to extend by word). Avoid.                         |
| 4   | Alt+letter (Mac: Option+letter)                                                            | ⚠️ browser menus (F, E, D; Firefox menu letters)         | ⚠️ same                          | ⚠️ types symbols that users may want (π, √)          | ⚠️ [Inf]                                  | Desmos uses Alt+T, Alt+S, Alt+G. Usable for a few letters, but no clear advantage over #1.                    |
| 5   | Ctrl+Shift+letter                                                                          | ⚠️ most letters are browser commands                     | ⚠️                               | ✅ mostly (Control+Shift on Mac is mostly free)      | ⚠️ many are OS commands                   | Avoid.                                                                                                        |
| 6   | Ctrl+/ (Mac: Command+/)                                                                    | ✅ [Inf]                                                 | ✅ [Inf]                         | ✅ [Inf]                                             | ⚠️ unverified                             | Desmos precedent for **help**. A reasonable alias.                                                            |
| 7   | Plain keys inside a modal "explore" sub-mode (arrows, Space, Enter, Home/End, digits)      | ✅ [Conf: focus mode passes almost all keys]             | ✅ [Inf]                         | ✅ unless Quick Nav is on in the field [Unconf]      | ✅ [Inf]                                  | MathCAT model. Enter and leave with a #1 chord or Enter/Tab, **never Escape**.                                |
| 8   | Escape                                                                                     | ❌ in auto focus mode (switches to browse) [Conf source] | ⚠️ may leave forms mode [Unconf] | ✅                                                   | ✅                                        | Don't use it for commands or to leave a sub-mode.                                                             |
| 9   | Numpad keys, Insert/Caps Lock combos, Search combos, Control+Option combos                 | ❌                                                       | ❌                               | ❌ (Control+Option and Caps Lock)                    | ❌ (Search)                               | Screen reader modifiers. Never.                                                                               |
| 10  | F-keys                                                                                     | ⚠️ browser F1/F3/F5/F6/F7/F10–F12                        | ⚠️                               | ⚠️ media keys unless Fn                              | ⚠️ top-row keys are system keys           | Avoid.                                                                                                        |

### A provisional mapping to try in the lab

Every key here is an [Inference] until it is tested. All are Alt+Shift on Windows and ChromeOS and Option+Shift on Mac, matched by `event.code`.

| Review command            | Suggested key                                                                               | Why                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Read all                  | Alt+Shift+R                                                                                 | R for read. Not taken by any listed browser or OS.                                         |
| Where am I                | Alt+Shift+W                                                                                 | W for where. Echoes the screen readers' own "where am I" wording.                          |
| Read current slot         | Alt+Shift+C                                                                                 | C for current.                                                                             |
| Read selection            | Alt+Shift+E                                                                                 | Avoid S (ChromeOS status area). E for extent. Pick another letter if this one feels wrong. |
| Help (list of keys)       | Alt+Shift+H, with Ctrl+/ (Mac: Command+/) as an alias                                       | Desmos precedent for Ctrl+/.                                                               |
| Repeat last announcement  | Alt+Shift+Y? (open)                                                                         | Only if needed. Screen readers already have their own (NVDA+X, VO-Z).                      |
| Explore mode (structural) | Alt+Shift+X to enter, then plain arrows / Space / Enter; Alt+Shift+X, Enter or Tab to leave | MathCAT-style. Avoids Ctrl+Alt+arrows (bad on Mac and ChromeOS) and Escape (NVDA).         |

## Passing a single key through

| Screen reader | Command                                   | Source                                       |
| ------------- | ----------------------------------------- | -------------------------------------------- |
| NVDA          | NVDA+F2, then the key                     | NVDA Commands Quick Reference 2026.2         |
| JAWS          | Insert+3 (number row); laptop Caps Lock+3 | Freedom Scientific `Keystrokes.txt`          |
| VoiceOver     | VO-Tab (Control+Option+Tab), then the key | Apple VoiceOver User Guide, general commands |
| ChromeVox     | Search+Shift+Escape, then the key         | Chromebook help, ChromeVox shortcuts         |

Ways to suspend more than one key:

- NVDA: sleep mode (NVDA+Shift+S, or NVDA+Shift+Z on laptop), or turning off single-letter navigation (NVDA+Shift+Space). Both are browse-mode concerns. [Confirmed]
- JAWS: layered keys such as Insert+Space, then Z (default mode). [Confirmed key; not a pass-through]

## Verify by hand

1. **JAWS forms mode:** do Alt+Shift+letter and Ctrl+Alt+arrows reach a textarea in Chrome and Firefox? Does Escape leave forms mode (with auto forms mode on and off)?
2. **NVDA focus mode:** confirm that Escape never reaches the page in automatic focus mode, and that Alt+Shift+R/W/C/E/H/X reach it, in the desktop and laptop layouts.
3. **VoiceOver:** confirm Option+Shift+letter arrives with the right `event.code` in Safari and Chrome. Does single-key or arrow-key Quick Nav, if on, steal keys inside a focused textarea? Confirm that Control+Option+arrows never reach the page (as expected for MathLive's and Desmos's Mac bindings).
4. **ChromeVox:** check Alt+Shift+letters other than the listed ones, Ctrl+/, and what the page actually receives for Ctrl+Alt+Up (a rewritten Home key, or nothing?).
5. **Windows layouts:** check Ctrl+Alt+letter / AltGr on one non-US layout, and the Intel screen-rotation hotkeys on typical school laptops.
6. **Firefox:** Alt+letter menu conflicts and whether Alt+Shift+letter is absorbed when the page has no accesskeys.
7. **Desmos JAWS advice:** read the Desmos help-centre JAWS page in a browser (blocked for automated fetch).

## Sources

- NVDA Commands Quick Reference 2026.2: <https://download.nvaccess.org/documentation/keyCommands.html>
- NVDA User Guide (browse mode, focus mode, math): <https://download.nvaccess.org/documentation/userGuide.html>
- NVDA source, `scriptHandler.py`, `browseMode.py`, `documentBase.py` (master): <https://github.com/nvaccess/nvda/tree/master/source>
- JAWS keystrokes (Freedom Scientific): <https://support.freedomscientific.com/Content/Documents/Manuals/JAWS/Keystrokes.txt>
- VoiceOver general commands: <https://support.apple.com/guide/voiceover/general-commands-cpvokys01/mac>
- VoiceOver text commands: <https://support.apple.com/guide/voiceover/text-commands-cpvokys06/mac>
- VoiceOver navigation commands: <https://support.apple.com/guide/voiceover/navigation-commands-cpvokys04/mac>
- VoiceOver Quick Nav: <https://support.apple.com/guide/voiceover/quick-nav-vo27943/mac>
- Mac keyboard shortcuts: <https://support.apple.com/en-us/102650>
- ChromeVox shortcuts: <https://support.google.com/chromebook/answer/7031755>
- Chromebook keyboard shortcuts: <https://support.google.com/chromebook/answer/183101>
- Chrome keyboard shortcuts: <https://support.google.com/chrome/answer/157179>
- Edge keyboard shortcuts: <https://support.microsoft.com/en-us/microsoft-edge/keyboard-shortcuts-in-microsoft-edge-50d3edab-30d9-c7e4-21ce-37fe2713cfad>
- Windows keyboard shortcuts: <https://support.microsoft.com/en-us/windows/keyboard-shortcuts-in-windows-dcc61a57-8ff0-cffe-9796-cb9706c75eec>
- MDN `accesskey`: <https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/accesskey>
- Desmos keyboard shortcuts (Windows and Mac `.docx`): <https://www.desmos.com/assets/docs/desmos-keyboard-shortcuts-windows.docx>, <https://www.desmos.com/assets/docs/desmos-keyboard-shortcuts-mac.docx>
- MathLive keybindings source: <https://github.com/arnog/mathlive/blob/master/src/editor/keybindings-definitions.ts>
- MathCAT navigation commands: <https://github.com/NSoiffer/MathCAT/blob/main/docs/nav-commands.md>
- Not reachable by automated fetch (403 or JS-only): Freedom Scientific hotkeys page, Desmos help centre, Mozilla Firefox shortcuts page.
