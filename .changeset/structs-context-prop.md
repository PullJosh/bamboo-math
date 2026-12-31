---
"@bamboo-math/input": patch
"@bamboo-math/input-react": patch
"@bamboo-math/input-svelte": patch
---

`MathInput` has a `structsContext` prop, which says what the names in the math mean, such as that `f` is a function. Changing `structsContext` on an input now also redraws the math at once, so a name such as `foo` turns upright without waiting for the next edit.
