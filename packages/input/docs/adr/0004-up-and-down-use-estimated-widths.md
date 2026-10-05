# Up and Down match a horizontal position estimated from the layout

- **Status:** Accepted
- **Date:** 2026-10-05

Up and Down keep the caret's horizontal position, the way they do in a text editor. But no rendering is available to navigation (see ADR 0003), so positions are estimated from layouts alone. A bead with no present slots is 1 wide, and so is an empty strand. A row is as wide as its children together, and a column as wide as its widest child, with narrower children centered. The caret lands on the gap whose estimated position is nearest its own. We chose this over measuring the rendered input so that navigation stays the same for every renderer and testable without one, and over plain percentages of a strand's length because those ignore centering, which is most of what makes moving between a numerator and a denominator feel right.

## Consequences

- Where a renderer draws a bead very differently from the estimate (left-aligned cases, wide glyphs), Up and Down can land a gap or so away from what the user sees.
