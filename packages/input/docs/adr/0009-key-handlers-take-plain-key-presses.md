# Key handlers take plain key presses, not DOM events

- **Status:** Accepted
- **Date:** 2026-10-09

A key handler receives a key press: plain data with the key, named as in `KeyboardEvent.key`, and whether Shift, Ctrl, Alt and Meta are held. It never receives a `KeyboardEvent`. Whatever owns the DOM turns events into key presses and calls `preventDefault` only when a key handler took the press. This keeps the package headless and every key handler testable with plain data, as moving the selection already is. It also lets an on-screen keyboard drive the same key handlers as a physical one, and keeps the door open to reimplementing the library in other languages (ADR 0001).

## Consequences

- A key handler can't read anything else on the event, such as `code`, `repeat` or `isComposing`. If one needs it, the key press gains a field.
- Key handlers write platform-neutral shortcuts with `Mod`, which means Cmd on a Mac and Ctrl elsewhere. Matching `Mod` needs to know the platform.
