# An input has editing modes that share its contents

- **Status:** Accepted; what unreadable text does is provisional, and so is everything about screen readers and braille until tested with their users
- **Date:** 2026-12-29
- **Amends:** ADR 0018, whose braille code preference becomes the editing mode preference

A braille reader edits math best as braille text, not as braille written out from beads (ADR 0016's amendment). Others want to type LaTeX. Rather than build a braille mode, **an input has any number of named editing modes, all defined by the input author**. The user can switch between them from the keyboard, and the page can from outside. ```ts
createInput({
plugins: [defaults()], // on in every rich mode
modes: [
richMode("math"),
richMode("chemistry", { plugins: [reactionArrows()] }),
textMode("latex", { format: latex() }),
textMode("nemeth", { format: nemeth() }),
],
preferenceOptions: { editingMode: { start: "math", store } },
});

```

## Rules

**What a mode is**

- A **rich mode** edits beads. Its own plugins add to the input's, and their shorthands and key handlers work only in that mode.
- A **text mode** edits text in a real text field, through a flat format (root ADR 0006). Braille displays need the text to really be there, for routing keys and the screen reader's own editing.
- **All modes share the bead types, the grammar and the value, and the value is always beads.** A bead type from any mode's plugins is known in all of them.
- With no `modes`, an input has one rich mode and works as it did.
- The current mode is the user preference `editingMode` (ADR 0018), so a toolbar and the keyboard change the same store. By default it's shared across the site's inputs, and an input without the chosen mode uses its own starting mode.

**Switching**

- Switching is always allowed and never changes the value. The input remembers the mode's exact text, so switching back with no edit restores it. The first edit makes the value what the new mode says.
- A bead the mode's format can't write is written as its contents. The input warns, on screen and aloud, that editing here will remove the rest.
- The caret goes to the nearest matching place. A selection collapses to its head.
- One undo history covers every mode. Steps made in a text mode also keep the exact text and caret, and undo never changes the mode. The input handles undo itself, not the browser.

**Text that can't be read** (provisional)

- The value holds what could be read, with an `unread` bead, a built-in bead type, for each part that couldn't. The issues are reported beside it. A value with an `unread` bead doesn't parse into structs.
- In a rich mode an `unread` bead can be selected, deleted or typed over, but not edited inside.
- If users or input authors find this awkward, the fallback is for the value to stay at the last contents that read. Its cost is that an app could grade an answer that isn't on screen.

**Copying**

- A text mode copies the selected text as `text/plain`, as any text field does, with the beads and the other formats if the selection reads.
- A braille mode copies Unicode braille, and has a separate "Copy as Braille ASCII" command. It accepts either when pasting. See `docs/research/braille-clipboard.md` at the repo root.
- That command is Alt+Shift+O (Option+Shift+O on a Mac), and copies the whole text if none is selected. Every text mode has it whose format has an `otherSpelling`, under that spelling's name. Typed or pasted Braille ASCII turns into Unicode braille at once, by the format's `respell`, which keeps every character in its place.

**Keys, announcements and the preview**

- Alt+Shift+F (Option+Shift+F on a Mac) goes to the next mode, and the help screen lists them all. With one mode it does nothing and isn't listed. Alt+Shift+M was the first choice, but ChromeOS takes it (`docs/research/pass-through-keys.md`).
- In a text mode the input is quiet while the user types, since the screen reader reads the field, and in NVDA an announcement replaces the braille on the display. It announces the new mode, the warning above, and what the user asks for with the review commands, such as reading the math or its problems.
- The field is marked invalid when its text can't be read, once typing pauses.
- In a text mode every key belongs to the field, except those of key handlers defined with `inTextModes`: undo, help, the review commands and the next mode.
- The drawn math shows below a text mode's field while it's focused or hovered, hidden from screen readers. An input author can move it or turn it off.

## Considered options

- **Fully independent modes**, each with its own bead types and grammar, converting through structs: rejected because contents often don't parse while being typed, so `x +` couldn't switch, and because every mode's grammar would have to agree on what `1/2x` means.
- **No modes: formats, a separate text field, and the app swaps them**: simpler here, but every app would have to handle the shortcut, focus, caret, undo and announcements. Most wouldn't, and braille users would pay for it.
- **A text mode as an input with only char beads**: rejected because the hidden textarea holds invisible characters (ADR 0015), which a braille display can't edit.
- **Refusing to switch** when a mode can't show the contents: rejected; users should move freely, and undo recovers an edit that lost something.
- **One `unread` bead for all of the text when any of it can't be read**: rejected because a partly right conversion is more useful, and remembering the text already keeps a round trip exact.
- **A key for each mode**: rejected because few keys are safe across browsers and screen readers.

## Consequences

- ADR 0017's reasons against a structural mode don't apply: these modes look different on screen, and a user chooses one and stays in it.
- `\frac{1}{2` reads as a finished ½ before its last brace is typed. The missing brace is still an issue.
- Moving the caret across a switch needs a map between text and beads in both directions. A marker character put at the caret, then read or written, shows where it lands. The preview doesn't draw the caret.
- The exact text of each mode is kept by the identity of the contents it was read into, beside the state rather than in it. So undo and switching find it, and a state that's copied or saved has only the beads, whose text is then written again.
- To check with users: that nobody misses that their text can't be read, that Alt+Shift+F reaches the input in every screen reader, and whether VoiceOver and JAWS show Unicode braille well.
```
