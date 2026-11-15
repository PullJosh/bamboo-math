# The highlight is rectangles the input measures, not backgrounds

- **Status:** Accepted
- **Date:** 2026-10-31

The highlight should look like a text field's: as few rectangles as the range's shape allows, so selecting a whole strand shows one rectangle. Painting a background on each element in the range gave a row of disconnected boxes, each as tall as its own bead and with gaps where margins space the beads apart. So `@math-libraries/input/dom` measures the drawn page, as the pointer does (ADR 0024), and draws the highlight as its own `[data-highlight]` elements behind the math, colored by the existing range and blurred range colors. `data-in-range` still marks what the range covers, but now only sets the range's text color.

- A strand range is one rectangle. It runs across from the x where the caret would be drawn at its first gap to the x at its last, so the margins between and around its beads are filled. It runs up and down to cover the border boxes of the beads it covers, and never less than the caret's extent above and below the strand's baseline, so a range over plain characters is about the caret's height, and a range over a short bead beside a tall one is no taller.
- A slot range is one rectangle per covered slot, its slot's border box, except that a block of cells in a grid or slot array is one rectangle bounding the cells. So a fraction's numerator and denominator show the bar between them unhighlighted, which tells the slots apart from the bead.

## Considered options

- **Widening each element's background with box-shadows or insets**: rejected because CSS on one element can't fill the space between a slot range's slots, or match the heights of neighbouring beads without measuring them.
- **The strand's full height for every range in it**, as a text editor uses the line's height: rejected because selecting `=` beside a sum with limits would be as tall as the sum.
- **Only the covered beads' heights**: rejected because a range over short beads would be shorter than the caret beside it.
- **Always the bounding rectangle of a slot range's slots**: rejected because it covers what lies between them and isn't selected, such as a sum's sign between its limits or a radical's sign between its index and radicand.

## Consequences

- The rectangles are measured again after every draw, when the input is resized and when fonts load, and while a pointer gesture draws its selection.
- Marks are always drawn in `currentColor`, so the range's text color recolors them too. `--math-input-mark-color` and `--math-input-range-mark-color` are gone.
- The caret is hidden while a highlight is shown, as in a native text field. The input still scrolls to keep the head in view.
- An input author restyles the highlight through `[data-highlight]`, for example rounding its corners. A bead renderer never draws it.
