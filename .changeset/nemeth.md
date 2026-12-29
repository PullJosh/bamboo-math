---
"@bamboo-math/nemeth": minor
"@bamboo-math/braille": minor
---

New packages: `@bamboo-math/nemeth` reads math in Nemeth braille into beads with `nemeth().read("⠹⠂⠌⠆⠼")`, and writes beads as Nemeth with `nemeth().write(strand)`. It reads Unicode braille and Braille ASCII, and writes Unicode braille. As a text mode, `textMode("nemeth", { label: "Nemeth", format: nemeth() })`, it lets users edit an input's math in Nemeth.

`defineNemethPiece` makes a piece that reads and writes a bead type of your own. `@bamboo-math/braille` has what braille formats share, such as `toBrailleAscii`.

How Nemeth is written where the code book leaves a choice may change, since braille readers haven't tested it yet.
