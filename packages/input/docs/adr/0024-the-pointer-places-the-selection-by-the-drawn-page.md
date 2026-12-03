# The pointer places the selection by the drawn page

- **Status:** Accepted
- **Date:** 2026-10-28
- **Amended:** 2026-11-23 by ADR 0032: a pointer gesture on an overlay's pointer target can edit the contents
- **Amended:** 2026-10-28, hit-test ties go to the more nested strand
- **Amended:** 2026-12-02, a drag's ties go first to the anchor's strand, and ties go into a slot only by its box

A pointer gesture places the selection the way it does in a native input, deviating only where the math forces it. A point maps to the gap whose drawn segment is nearest it, anywhere in the input: a gap's segment is the vertical line where the caret would be drawn there, at the gap's x and as tall as its strand's drawn box. Exact ties go to the outer strand (decided since: ties go to the more nested strand; see the amendment below). So a click at the height of an exponent's last character goes into the exponent, and one at the baseline beside it goes after the power bead, and a click below everything lands on the nearest gap, as a native textarea puts the caret on its nearest line. Keyboard navigation still comes from the layout only (ADR 0003, ADR 0004). A click is about what the user sees, so it is the one thing that measures the page; that happens in `@math-libraries/input/dom`, which hands the core a position.

While a drag or Shift+click puts the head inside a bead off the anchor's path, the head is snapped to the gap beside that bead in the anchor's path, on the side away from the anchor: the state a Shift move would reach (ADR 0005, ADR 0006). In a different slot of the anchor's own bead, which gives a slot range, the head keeps the gap the pointer hit. A double-click selects the chunk under the pointer and a triple-click the strand, and a drag after either grows by whole chunks.

A pointer gesture, from press to release, is one transaction. The selection is drawn on every move, and announced once on release with the default selection announcement. The gesture sets the selection through the same request that code on the page uses, and it is built in: there is no pointer handler for input authors to replace yet.

## Considered options

- **Estimating positions from the layout**, as Up and Down do: rejected because a click has to land on what is drawn, and a renderer can draw a bead far from the estimate.
- **The deepest strand whose drawn box contains the point**, then the nearest gap in it: rejected because small slots such as exponents are hit only inside their tight boxes, so a click just beside an exponent's text went past the whole bead.
- **Leaving the head where the pointer is**, inside a bead off the anchor's path: rejected because the selection would then hold a state that keyboard moves never produce, and the next Shift press would change nothing on screen, breaking ADR 0006.
- **A transaction for each pointer move**: rejected because a screen reader would hear every gap the pointer crossed.

## Consequences

- Clicking the middle of a wide fraction's bar puts the caret in the numerator or denominator, whichever is nearer, not beside the fraction.
- Only the primary button places the selection. Other buttons, and Ctrl+click on a Mac, only focus the input. A touch tap places the caret like a click; touch drags, long presses and selection handles wait for touch support.
- Dragging past the input's edges keeps tracking the pointer, and the input scrolls to follow the head.

## Amendment (2026-10-28): ties go to the more nested strand

Ties first went to the outer strand. Measured in browsers, that broke the example above: the root strand's line box reaches most of the way up an exponent, and the exponent's last gap and the gap after its bead are drawn at the same x. A click beside the 2 of x² was inside both segments, a tie, and landed after the bead. Ties now go to the more nested strand, within half a pixel, since edges that meet can measure a hair apart. A click at the baseline beside the exponent still lands after the bead, since it's below the exponent's segment and inside the outer one.

## Amendment (2026-12-02): a drag's ties go first to the anchor's strand, and ties go into a slot only by its box

Sending every tie into the more nested strand broke drags. The gap before a power bead and its exponent's first gap are drawn at the same x, so a drag rightward from before x², at the exponent's height, tied there and went into the exponent. A drag into a bead off the anchor's path selects the whole bead, so the selection jumped from nothing straight to x², with no step selecting only the x. That happens at the height of the middle of a tall sign such as ∫ or ∑ placed before x² or i². During a drag, ties now go first to the gap that goes into the fewest beads off the anchor's path, and then to the more nested strand as before. A click has no anchor and is unchanged. So is a drag starting inside the exponent, since both of its tied gaps are equally close to the anchor's path.

Sending ties into the more nested strand also broke clicks past the end of the input. A piecewise bead's condition cells end at the bead's right edge, so their last gaps are drawn at the same x as the gap after the bead. A click in the empty space to the right, at a cell's height, tied there and went into the cell. Far enough out, the half-pixel window made it a tie between the rows too, since both distances are mostly horizontal. Now a tie goes into the more nested strand only when the point is in that strand's box, or beside it within half the strand's em. Otherwise it goes to the outer strand, as a click right of a line in a textarea goes to the end of that line. A click just beside the 2 of x², at its height, still goes into the exponent, and one far to its right goes after the power bead.
