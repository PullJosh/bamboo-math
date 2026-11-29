# Key handlers take actions in a transaction

- **Status:** Accepted
- **Date:** 2026-10-16
- **Amended:** 2026-11-29, the transaction gives built-ins what they took from private helpers (root ADR 0004)

A key handler used to return an edit: `handle(press, state, ctx)` gave back the new state, or an `EditResult` with `undo`, `shorthands` and `clipboard` settings. Announcements, review commands and user preferences each needed another way for a key press to do something, and every one would have been another returned field. Instead, a key handler gets a transaction, `handle(press, tx)`, and takes actions in it: `tx.insert(…)`, `tx.delete()`, `tx.select(…)`, `tx.announce(…)`, `tx.preferences.set(…)`, `tx.setClipboard(…)` and so on. Each action runs one of the exported pure helpers on a draft, and `tx.state` and `tx.preferences` always show the draft as it stands. Nothing reaches the DOM, the preference stores or the history until the transaction ends. Then `handleKeyPress` returns plain data, `{ state, announcement?, preferences?, clipboard? }`, and whatever owns the DOM applies it. The core stays headless and every key handler stays testable with plain data (ADR 0001, ADR 0009), with no fake input.

Actions exist only inside a transaction. The input itself has none: code on the page that wants to act as the user would calls `input.act((tx) => …)`, which runs the same kind of transaction without a key press. Replacing the contents from code, as a controlled value does, stays outside transactions and isn't an edit.

What used to be settings now follows from the actions taken:

- **Ignoring a press:** a key handler that takes no action ignores the press, and the next one gets it. Undo with nothing to undo still calls `undo()`, so it's taken; Tab with no empty slot calls nothing, so the browser moves focus.
- **Undo:** a transaction that changes the contents is one undo step. One that changes only the selection records nothing, but ends a run of typing. `insert(beads, { mergeTyping: true })`, as the transaction's only edit and at a caret, merges into a run of typing. `undo()` and `redo()` are actions, and key handlers never write the history.
- **Shorthands:** `insert(beads, { applyShorthands: true })` asks for them. They are checked once the transaction ends, at the caret, so replacing one is a step of its own after the transaction, and undoing it brings back what the user typed (ADR 0008). Both insert options default to off.
- **Announcements:** the engine works out a default announcement from the states before and after the transaction, after any shorthand. Any `announce` replaces it; several are said in order.
- **User preferences:** `tx.preferences.get`, `set` and `allowed`. Changing one isn't an edit and is never undone. Setting a value the input doesn't allow throws. The core takes the current values as plain data, and whatever owns the DOM reads and writes the stores (ADR 0018).
- **Clipboard:** `setClipboard` only works when the key press came with the clipboard, from a copy or cut event (ADR 0009). Anywhere else, including `act`, it throws.

A transaction is all-or-nothing. If a key handler throws, an action fails, or a shorthand throws, nothing is applied. The bead type check runs after each action, so its error names the action that caused it. Every error and warning says, in words a developer can act on, what went wrong and what to do about it.

## Considered options

- **Keeping returned edits and adding fields** for announcements and preference changes: rejected because each new kind of effect grows the result, and chaining helpers by hand stays clumsy.
- **Actions on the live input**, applied at once: rejected because grouping actions into one undo step, reading state halfway through and telling whether a press was ignored all get hard, and tests would need a recording fake.
- **A `type` action** for typing, separate from `insert`: rejected for one `insert` with two options, so the choice is explicit and both default to off.
- **Checking shorthands right after the insert that asked for them**: rejected because replacing a shorthand must be an undo step of its own, which would make it the one exception to "a transaction is one undo step".
- **Writing the clipboard with the async Clipboard API** outside copy and cut events: rejected because Firefox and Safari accept only standard types there, so copied beads would paste back as plain text.

## Consequences

- `UndoSetting`, `EditResult`, `KeyHandlerContext` and `ctx.edit` go away, and `defineKeyHandler` takes only `keys` and `handle`.
- The pure helpers (`insert`, `deleteRange`, `wrap`, …) stay exported for code outside an input, and the built-in actions are written with them. `tx.replace({ root, selection })` covers edits no action does, such as a custom bead type's.
- Within a key handler, `tx.state` doesn't show a shorthand's replacement, which comes after the transaction.
- A key handler can't swallow a key press without taking an action. If one needs to, the transaction gains an action for it.

## Amendment (2026-11-29): what built-ins took from private helpers

Built-in key handlers read the selection's range, the clipboard content of the selection, the review readings and the preference values from core helpers a plugin author can't import (#238), which fails root ADR 0004's copy test. The transaction now gives them: `tx.range` is what the draft's selection covers; `tx.setClipboard()` with no content puts the selection's clipboard content on the clipboard, and returns `false` for a caret; `tx.readAloud(part)` returns the review readings (`"all"`, `"position"`, `"slot"`, `"selection"`) at the user's verbosity, for `announce`; and `tx.preferences.allowed(name)` lists the allowed values in the preference's own order, so cycling through them needs no list of every value. The helpers stay private.
