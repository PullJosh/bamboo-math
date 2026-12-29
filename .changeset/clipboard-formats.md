---
"@bamboo-math/input": minor
"@bamboo-math/input-react": minor
"@bamboo-math/input-svelte": minor
---

You can choose the formats an input copies and pastes with the new `clipboard` option, a map from MIME type to format. The default is plain text as `text/plain` and LaTeX as `application/x-latex`, as before. `clipboard: { "text/plain": latex() }` copies LaTeX as the plain text. Beads are always copied as well, so math moves between inputs without loss.

A plugin can say how its beads are written and read in each format with `formatPieces`, a list of pieces made with `defineLatexPiece`, `definePlainTextPiece` and the like. A plugin's beads now paste back from plain text and LaTeX, where before they were only written. If a clipboard format can't write one of an input's bead types, the input logs a warning to the console that says which piece to add.
