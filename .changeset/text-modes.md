---
"@bamboo-math/input": minor
"@bamboo-math/input-react": minor
"@bamboo-math/input-svelte": minor
---

An editing mode can be the text of any format, such as LaTeX: `modes: [richMode("math"), textMode("latex", { label: "LaTeX", format: latex() })]`. The user edits the text in a real text field, with the drawn math below it, and the contents follow as beads. Text that can't be read is kept in `unread` beads, and `input.issues` says what's wrong. Switching never changes the contents, switching back restores the exact text, and one undo history covers every mode.

A key handler works in text modes only if it's defined with `inTextModes: true`. Undo, help, the review commands and the key for the next mode are.

Themes can restyle the field (`[data-bamboo-text]`) and the preview (`[data-bamboo-preview]`).
