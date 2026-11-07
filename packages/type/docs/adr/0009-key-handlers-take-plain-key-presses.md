# Key handlers take plain key presses, not DOM events

- **Status:** Accepted
- **Date:** 2026-10-09
- **Amended:** 2026-10-09, key presses can carry the clipboard, and edits can put content on it
- **Amended:** 2026-10-15, key presses carry the physical key as `code`
- **Amended:** 2026-10-16, copy and cut put content on the clipboard with a transaction's `setClipboard` action (ADR 0019)

A key handler receives a key press: plain data with the key, named as in `KeyboardEvent.key`, and whether Shift, Ctrl, Alt and Meta are held. It never receives a `KeyboardEvent`. Whatever owns the DOM turns events into key presses and calls `preventDefault` only when a key handler took the press. This keeps the package headless and every key handler testable with plain data, as moving the selection already is. It also lets an on-screen keyboard drive the same key handlers as a physical one, and keeps the door open to reimplementing the library in other languages (ADR 0001).

The clipboard follows the same rule. A browser only hands over what the clipboard holds in a `paste` event, and only lets a page write to it freely in a `copy` or `cut` event, never in the `keydown` before them. So copy, cut and paste are key handlers like any other, for Mod+C, Mod+X and Mod+V, but they only take a key press that carries a `clipboard`: what it holds, by MIME type, for a paste, or nothing, for a copy or cut. Copy and cut put content on the clipboard with the transaction's `setClipboard` action, which throws on any other key press and in `act` (ADR 0019), and `handleKeyPress` hands it back beside the new state. Whatever owns the DOM leaves a Mod+C, Mod+X or Mod+V keydown alone, since no key handler takes it, turns the event the browser then fires into the matching key press with the clipboard, and writes out the content the transaction put on the clipboard. Reading and writing both go through the event's `clipboardData`, never the async Clipboard API, which in Firefox and Safari takes only standard types, so copied beads would paste back as plain text.

A key press also carries `code`, the physical key, named as in `KeyboardEvent.code`. Review commands use Alt+Shift+letter, which is Option+Shift+letter on a Mac, and Option turns `key` into another character (Option+Shift+R gives "‰"). Matching the letter needs the physical key. On layouts other than US QWERTY, those letters follow the key's position, not its label.

## Considered options

- **Giving key handlers a clipboard object to read and write**: rejected because reading the clipboard outside a paste event is asynchronous and asks the user's permission, and key handlers take their actions synchronously.
- **Exporting copy and paste functions for the DOM to call outside the key handlers**: rejected so that copy, cut and paste can be replaced or removed like any other built-in, and so an on-screen keyboard with its own clipboard can drive them.

## Consequences

- A key handler can't read anything else on the event, such as `repeat` or `isComposing`. If one needs it, the key press gains a field.
- Key handlers write platform-neutral shortcuts with `Mod`, which means Cmd on a Mac and Ctrl elsewhere. Matching `Mod` needs to know the platform.
- `handleKeyPress` returns the state inside a result, `{ state, clipboard }`, rather than the state itself. It also carries an announcement and preference changes (ADR 0019).
- Copying from the Edit menu works too, since it fires the same events as the keys.
