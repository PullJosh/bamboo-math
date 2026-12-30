# @bamboo-math/nemeth

## 0.2.0

### Minor Changes

- 3b03980: New packages: `@bamboo-math/nemeth` reads math in Nemeth braille into beads with `nemeth().read("⠹⠂⠌⠆⠼")`, and writes beads as Nemeth with `nemeth().write(strand)`. It reads Unicode braille and Braille ASCII, and writes Unicode braille. As a text mode, `textMode("nemeth", { label: "Nemeth", format: nemeth() })`, it lets users edit an input's math in Nemeth.

  `defineNemethPiece` makes a piece that reads and writes a bead type of your own. `@bamboo-math/braille` has what braille formats share, such as `toBrailleAscii`.

  How Nemeth is written where the code book leaves a choice may change, since braille readers haven't tested it yet.

### Patch Changes

- Updated dependencies [64ca0ea]
- Updated dependencies [de41f64]
- Updated dependencies [2c665e5]
- Updated dependencies [f46225e]
- Updated dependencies [5d45891]
- Updated dependencies [39ae2d1]
- Updated dependencies [3b03980]
- Updated dependencies [3b03980]
- Updated dependencies [9a17e80]
- Updated dependencies [5246d65]
- Updated dependencies [4da1d7d]
- Updated dependencies [5f5e742]
- Updated dependencies [52d6da1]
- Updated dependencies [6e97002]
  - @bamboo-math/parse@0.2.0
  - @bamboo-math/strands@0.2.0
  - @bamboo-math/braille@0.2.0
