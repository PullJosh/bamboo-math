---
"@bamboo-math/input": minor
"@bamboo-math/input-react": minor
"@bamboo-math/input-svelte": minor
---

An editing mode can be the text of any format, such as LaTeX: `modes: [richMode("math"), textMode("latex", { label: "LaTeX", format: latex() })]`. The user edits the text in a real text field, and the contents follow as beads. The drawn math shows below it, for anyone who reads the math and not the text, with what's selected in the text highlighted in gray. The mode's name shows in small type at the top of the input. Themes can set the highlight with `--bamboo-preview-range-color` and `--bamboo-preview-range-outline`. Text that can't be read is kept in `unread` beads, and `input.issues` says what's wrong. Switching never changes the contents, switching back restores the exact text, and one undo history covers every mode.

A key handler works in text modes only if it's defined with `inTextModes: true`. Undo, help, the review commands and the key for the next mode are.

Themes can restyle the field (`[data-bamboo-text]`), the mode's name (`[data-bamboo-mode-name]`) and the preview (`[data-bamboo-preview]`).
