# A read-only input refuses the user's edits, not code's

- **Status:** Accepted
- **Date:** 2026-12-19

Pages want to show math with the input's own drawing without letting it be edited: a worked example, a computed result, a preview of a value. They could draw it some other way, as with KaTeX, but then it looks different from the input beside it, can't be selected or copied the same way, and isn't read aloud the same way.

So an input can be **read-only**: `createInput(el, { readOnly: true })`, or `input.readOnly = true` at any time, and a `readOnly` prop in React and `readonly` in Svelte, each named as its framework names a text field's attribute. It behaves as a `<textarea readonly>` does (Native first):

- **The user still reaches it.** It takes focus and stays in the tab order, the caret and selection move by keyboard and pointer, copying works, and the help screen and review commands work. The hidden textarea is itself `readonly`, so screen readers say it's read-only and phones don't open their keyboard; it needs no `aria-readonly`, which ARIA asks authors not to add beside the native attribute.
- **Nothing the user does changes the contents.** Typing, IME text, Backspace and Delete, paste, cut, undo and redo, shorthands, key handlers that edit, and clicks and drags on pointer targets all do nothing.
- **Code still changes them.** Setting `value` or `state`, `act` and `hold` all work, as a read-only field's `value` and `setRangeText` do. `readOnly` keeps the user out, never the page.
- **It's marked for styling** with `data-readonly` on the element. The default stylesheet draws it as it draws any input, a field, as browsers do a read-only field; an author who wants plain math drops the field's border, padding and background, which have no specificity in the default stylesheet.

**One gate.** Every transaction the user starts, from a key press, text the browser types, a click on a pointer target or a drag, already passes through a few places in the DOM layer before it's applied. Each now asks the same question of its result: does it leave the root strand as it was? If so, it's applied, since it only moved the selection, copied, changed a preference or opened help. If not, it's dropped whole, so an edit that also moves the caret doesn't move it. A key press a handler took is still cancelled, as a read-only textarea ignores the key, and a refused click goes through to the math, as a click that takes no action does (ADR 0032). Nothing is patched per event, and a third-party key handler or overlay is refused the same way as a built-in, without knowing about read-only inputs.

**Overlays are told.** `PluginView` gains `readOnly`, so a plugin whose overlay only edits draws nothing on a read-only input. `matrixResizing` and `scrubbableDecimals` do. Turning `readOnly` on cancels a drag the user is making.

## Considered options

- **Gating `act` too**, as a toolbar button that inserts a fraction acts for the user: rejected because `act` is the page's way of editing, like `setRangeText`, which works on a read-only field, and because a page showing a computed result would lose undo steps and listeners for its own edits. A toolbar checks `input.readOnly` itself, as a page disables its buttons for a read-only field.
- **Gating inside `runTransaction`**, by telling the core the input is read-only: rejected because the core can't tell the user's transactions from code's; only the DOM layer knows where a transaction came from.
- **Refusing each action in the transaction**, such as `tx.insert`, as it's called: rejected because a key handler that edits and then announces would run half its work, and the gate would have to know every action that edits, including `replace`.
- **Letting a refused key press pass to the next key handler**: rejected because the next handler would see a key the first already claimed, and could do something the user never asked for.
- **A `disabled` option** as well, which takes the input out of the tab order and dims it: left out until something needs it. Added since, in ADR 0038.
- **Hiding the caret** while read-only, as some browsers do in a read-only field: rejected because the caret is the only sign of where the keyboard selection is, and the input's selection still moves. It stops blinking instead, as in a read-only field in Chrome, so it doesn't look like a place to type.

## Consequences

- A transaction that rebuilds the root strand with the same beads counts as an edit and is refused. None of the built-in selection moves does.
- The help screen lists only what works on a read-only input: `helpSections` leaves out shorthands and the built-in "Editing" and "Structures" sections. A plugin with editing shortcuts in a section of its own leaves them out through the help screen's `sections` option. The help hint is unchanged: it names the help key, which still works, and screen readers already say the input is read-only.
- The undo history is kept while read-only, so turning it off again lets the user undo what they did before.
- A read-only input with empty slots still shows their boxes, as an editable one does; a page showing finished math gives it contents with none.
