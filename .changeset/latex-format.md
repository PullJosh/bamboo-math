---
"@bamboo-math/latex": minor
"@bamboo-math/strands": patch
---

`@bamboo-math/parse-latex` is now `@bamboo-math/latex`, which writes LaTeX as well as reading it. Replace `parseLatex(text)` with `latex().read(text)`, and `parseLatex(text, { symbols })` with `latex([defaultLatex({ symbols })]).read(text)`. What comes back is the same, except that an issue about a misplaced `\text{if}` or an unfinished `\begin{…}` can cover a different part of the text. `latex().write(strand, { names }).result` writes beads as LaTeX.

LaTeX can be extended: `defineLatexPiece` makes a piece that reads and writes a bead type of your own, and `defaultLatex({ fractions: false })` leaves out a built-in one.
