---
"@bamboo-math/ueb": minor
---

A new package: `@bamboo-math/ueb` reads math in Unified English Braille into beads with `ueb().read("⠼⠁⠌⠃")`, and writes beads as UEB with `ueb().write(strand)`. It works as `@bamboo-math/nemeth` does: it reads Unicode braille and Braille ASCII, lets users edit an input's math in UEB as `textMode("ueb", { label: "UEB", format: ueb() })`, and takes pieces of your own made with `defineUebPiece`.

The math is all in grade 1, without the indicators that say so. How it's written where the guidelines leave a choice may change, since braille readers haven't tested it yet.
