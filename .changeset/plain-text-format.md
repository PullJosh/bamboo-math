---
"@bamboo-math/plain-text": minor
"@bamboo-math/input": minor
"@bamboo-math/input-react": minor
"@bamboo-math/input-svelte": minor
---

Pasting plain text reads it as math: `(x+1)/2` pastes as a fraction, `x^2` with a superscript, `sqrt(x)` as a root and `pi` as π, where it used to paste as separate characters. `1/2x` is ½ times x. Text that doesn't read as math still pastes as characters. The new package `@bamboo-math/plain-text` does the reading, with `plainText().read(text)`, and writes beads as plain text with `plainText().write(strand)`.

Plain text can be extended: `definePlainTextPiece` makes a piece that reads and writes a bead type of your own, with any word it reads, such as `bar`.
