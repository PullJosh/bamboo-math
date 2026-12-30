# @bamboo-math/ueb

## 0.2.0

### Minor Changes

- c54f941: A new package: `@bamboo-math/ueb` reads math in Unified English Braille into beads with `ueb().read("⠼⠁⠌⠃")`, and writes beads as UEB with `ueb().write(strand)`. It works as `@bamboo-math/nemeth` does: it reads Unicode braille and Braille ASCII, lets users edit an input's math in UEB as `textMode("ueb", { label: "UEB", format: ueb() })`, and takes pieces of your own made with `defineUebPiece`.

  The math is all in grade 1, without the indicators that say so. How it's written where the guidelines leave a choice may change, since braille readers haven't tested it yet.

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
