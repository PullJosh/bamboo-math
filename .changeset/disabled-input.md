---
"@bamboo-math/input": patch
"@bamboo-math/input-react": patch
"@bamboo-math/input-svelte": patch
---

Inputs can be disabled, like a `<textarea disabled>`: `createInput(el, { disabled: true })` or `input.disabled = true`, and the `disabled` prop in React and Svelte. A disabled input can't be focused, leaves the tab order, ignores the pointer and keyboard, and is dimmed by the default stylesheet; code can still change it. The element gets `data-disabled`, and overlays see `disabled` in their view, with `readOnly` true too, so `matrixResizing` and `scrubbableDecimals` hide.
