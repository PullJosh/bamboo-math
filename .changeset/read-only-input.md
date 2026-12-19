---
"@bamboo-math/input": patch
"@bamboo-math/input-react": patch
"@bamboo-math/input-svelte": patch
---

Inputs can be read-only, like a `<textarea readonly>`: `createInput(el, { readOnly: true })` or `input.readOnly = true`, the `readOnly` prop in React and `readonly` in Svelte. The user can still focus, select and copy, but can't change the contents; code still can, through `value`, `state`, `act` and `hold`. Its caret shows but doesn't blink, as in a read-only field in Chrome. Its help screen lists only the commands that work there. The element gets `data-readonly` for styling, and overlays see `readOnly` in their view, so `matrixResizing` and `scrubbableDecimals` hide on a read-only input.
