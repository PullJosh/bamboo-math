# Open questions

Decisions we know we must make but have deliberately put off. Remove an entry once it is decided and recorded elsewhere.

## Editing

- **Tab and Shift+Tab.** What they do inside an input, and how to avoid trapping keyboard focus inside it. Accessibility is the main concern.
- **Adding and removing rows and columns.** What the user does to grow or shrink a slot array. Pressing Enter on the bottom row to add a row is a candidate; there is no idea yet for adding columns or deleting rows and columns. The layout must carry enough information to support whatever is chosen.
- **Geometry-based landing for Up and Down.** For now the caret lands at the end of the target strand. Eventually it should land near the caret's previous horizontal position.
- **Selection.** A selection has an anchor and a head that are always in the same strand. When the head moves into a different strand, the selection must be lifted to the nearest strand containing both ends and expanded to cover everything it already included, staying a flat range of beads in one strand. Decide exactly how lifting works, and how the selection behaves as the head moves back.
- **Deletion at slot boundaries.** What Backspace at the start of a slot (or Delete at its end) does: leave the bead, delete it, or unwrap it into the surrounding strand. Unwrapping is bead-specific and isn't expressed by a layout, so this may be the first real pressure against ADR 0003.
- **Overriding navigation per bead type.** Not allowed (ADR 0003). Revisit when a bead type, such as long division, needs it.

## Structural editing and screen readers

- **Structural editing mode.** Selecting one bead at a time and moving through the nesting. Not built yet, but the layout should already hold what it needs.
- **Reading order.** Visual order isn't always reading order: an integral is read lower limit first, but its layout lists the upper limit first. Decide whether a layout can declare a separate reading order when building structural editing and screen reader support.

## Testing

- **A text notation for test fixtures.** Something like `x fraction(numerator: [1|], denominator: [2])`, with `|` marking the caret, would make navigation tests far easier to read than plain data. For now tests use `bead()` and plain caret paths; this needs a bigger discussion.
