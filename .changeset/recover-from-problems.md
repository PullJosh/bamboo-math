---
"@bamboo-math/strands": minor
"@bamboo-math/latex": minor
"@bamboo-math/plain-text": minor
"@bamboo-math/input": minor
---

A format can read text that has problems and still give beads, for an editor of the text itself: `latex().read("\\frac{x+\\foo}{2}", { recover: true })`. What's around a problem keeps its structure, something missing becomes an empty slot, and text that can't be read becomes an `unread` bead, a new built-in bead type that every input draws and reads aloud. The problems are still reported in `issues`. Reading without `recover`, and pasting, work as before.

`defineFormat` needs a new function, `unread(text)`, which writes an unread bead's text back. A parselet can tell that its format is recovering from `reader.context.recovering`.

The color of unread text in an input is `--bamboo-unread-color`.
