# Marks are named by their character

- **Status:** Accepted
- **Date:** 2026-11-25

ADR 0025 gave bead renderers `mark(shape, { side })`, where a shape is an SVG path the input stretches, and the closing mark is the opening one mirrored. A math font has its own drawing of each stretchy character, keyed by the character, and its closing marks aren't always mirror images of its opening ones (ADR 0033). So a mark is now named by its character: `mark("(")`, `mark(")")`, `mark("⌈")`, `mark("⏞")`. The input draws, in order, the first of:

1. the font's own drawing of that character, when the input has a math font whose font stylesheet has one;
2. the input's built-in shape for it, for `( ) [ ] { } ⟨ ⟩ | ‖ √` and their closing forms, mirrored or turned as before;
3. the shape the bead renderer passes as a fallback, `mark("⌈", { shape: ceilShape })`;
4. the character as text, at its own size, unstretched.

`mark` takes `MarkCharacter | (string & {})`, so editors offer the characters the built-in shapes and the shipped fonts know, and any other character is still accepted. A mark that isn't a character, such as a fraction's bar, is still `mark(shape)`, which keeps `side`. The bar takes its thickness from the font's rule thickness when there's a math font.

## Considered options

- **Keeping shapes, and having the font stylesheet match the built-in shapes' names**: rejected because a custom bead's own shapes would never get the font's drawing, and the font's closing marks couldn't be used.
- **No fallback for characters without a shape**: rejected because a bead renderer would then draw nothing in an input without a math font.

## Consequences

- The built-in renderers switch to characters, and `MarkShape` gains an optional `char`, which a font stylesheet matches.
- A font stylesheet carries a rule for every stretchy character in its font, not just the ones the built-in renderers use.
- A lying mark is named by its horizontal character, such as `⏞` above and `⏟` below, rather than by turning an upright one.
