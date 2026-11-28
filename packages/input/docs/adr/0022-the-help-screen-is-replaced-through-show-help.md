# The help screen is replaced through `showHelp` and lists key handlers that describe themselves

- **Status:** Accepted (provisional until tested with blind users)
- **Date:** 2026-10-19
- **Amended:** 2026-11-28, by root ADR 0004 and issue #222: one factory, `helpScreen(options?)`, replaces `defaultShowHelp` and `defineShowHelp`, and is the default. `listShortcuts`, `listShorthands`, `keysLabel`, `keysSpoken`, `effectivePreference` and `detectPlatform` are private; a custom help screen starts from `helpSections(input)`, which gives each item's keys as shown and as spoken.

The help review command used to speak a short list of commands. Now Alt/Option+Shift+H and Ctrl+/ open a help screen: by default a modal dialog that lists the input's shortcuts and lets the user change their user preferences. Sighted keyboard users get help too, and every input gives the user a way to change verbosity, arrow movement and the rest without the input author building one.

A key handler can't touch the page (ADR 0009), so the help key handler takes a new action, `tx.showHelp()`. `handleKeyPress` returns `showHelp: true` beside the announcement, preferences and clipboard, and whatever owns the DOM calls the `showHelp(input)` option. A button on the page opens the same help screen with `input.act((tx) => tx.showHelp())`. Opening help isn't an edit and has no default announcement: the screen reader reads the dialog.

The input author replaces the help screen with that option, as they replace the announcer with `announce` (ADR 0021), and the React and Svelte adapters pass it through as a prop. Left out, it is `defaultShowHelp`. To change only part of it, `defineShowHelp({ title, intro, preferences: false, sections })` makes one with other words, without the preference controls, or with sections of the author's own, the way `defineSlashFraction` makes a customized `slashFraction` (ADR 0011). The default is built only from the public functions below, so an author who outgrows the options can copy it. To leave help out, the author filters out the help key handler; there is no `showHelp: false`. The `aria-description` hint names the help key only while a key handler for it is in the config.

Key handlers and shorthands can describe themselves for the help screen with an optional `help: { name, section? }`. `listShortcuts(keyHandlers, platform)` gives, in config order, every key handler that has one, as a shortcut: its name, section and keys, resolved for the platform (Cmd or Ctrl for `Mod`, Option for Alt on a Mac, the printed letter for a key matched by `code`) as structured data. `keysLabel` and `keysSpoken` format them for display ("⌥⇧R", "Alt+Shift+R") and for speech ("Option Shift R"). `listShorthands(shorthands)` does the same for shorthands. They are plain functions of the config, so a custom help screen stays current with `useMemo` in React or `$derived` in Svelte, and `/dom` exports `detectPlatform()`, the same detection the input uses. The built-ins that describe themselves are the review commands, cycling verbosity and the keys that build math, such as `/` and `^`, and every built-in shorthand. Arrows, Backspace, typing, the clipboard, select all, undo and redo work as in any text field, as does Tab, which the input leaves to the browser, and aren't listed.

A help screen reads and changes user preferences like any other code on the page (ADR 0018): through the preference stores, or the author's own state in React and Svelte. `effectivePreference(stored, { start, allowed })` is exported, the rule the input itself uses, so a help screen shows the value the input actually uses rather than the user's raw choice.

The default dialog is a `<dialog>` created inside the input's element when help opens, opened with `showModal()` and removed when it closes, with focus back on the input. Like the live region (ADR 0021), it then goes wherever the input goes, into another dialog or a shadow root. Each preference is one `<label>` and `<select>`, offering only the values this input allows; a preference with one allowed value isn't shown, and a change applies at once. A Close button has focus when it opens, and Escape or the help key closes it too. It is styled with classes and CSS custom properties, like the input.

## Considered options

- **Keeping the spoken list as the default**, with a dialog opt-in: rejected because most inputs would then offer no way to change preferences besides Alt/Option+Shift+V, and sighted keyboard users would get no help at all.
- **Replacing the help key handler to open the author's dialog**: not possible, since key handlers can't open anything on the page.
- **A hand-written list of commands in the config**: rejected because it goes stale as soon as a key handler is added, removed or replaced.
- **`input.shortcuts` with change events**, and hooks in the adapters: rejected because shortcuts change only when the key handlers do, which the author already holds, and they would exist only once the input is mounted.
- **`showHelp: false`** to leave help out: rejected because the help key would still be taken and do nothing, so the key would be swallowed silently instead of reaching the page or the screen reader.
- **Changing preferences through `input.act`** from the help screen: rejected because a help screen is code on the page, which ADR 0018 already covers.
- **Radio buttons** for the preferences: rejected for a `<select>` each, one label and one control per preference.
- **Appending the dialog to `<body>`**: rejected for the reasons ADR 0021 gives for the live region.

## Consequences

- Key handlers regain an optional field, though not a name that code can use (see the amendment to ADR 0011).
- Shortcut and shorthand names are English, translated later with the rest of the speech.
- NVDA may take Escape to leave focus mode; the Close button and the help key still close the dialog.
- What testing with blind users should check: whether users find help from the description hint, whether the dialog reads well and is quick to leave, and whether the shortcuts listed are the ones they need.
