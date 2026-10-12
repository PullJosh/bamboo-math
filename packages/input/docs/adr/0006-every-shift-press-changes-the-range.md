# Every Shift press changes the range

- **Status:** Accepted
- **Date:** 2026-10-06
- **Amended:** 2026-10-09, Left and Right land at the far edge of a slot other than the anchor's

ADR 0005 keeps the head out of beads off the anchor's path, but that alone still left presses that changed nothing: once Shift+Down took the head from a numerator into its denominator, the whole fraction was selected, and Shift+Left and Shift+Right then moved the head around inside the denominator without changing the range. So we made the rule general: with Shift held, every press changes the range, unless the move has nowhere to go (the edge of the input, or Up and Down that no column takes). While the head is in a different slot of a bead from the anchor, its gap there doesn't matter to the range, so Shift moves take it from slot to slot instead of gap to gap, Left and Right along rows and Up and Down along columns, as far as it takes to change the range (a slot array is covered by whole items, so the next slot can already be covered). Past the last slot that way, Left and Right go out into the strand that holds the bead, to the gap beside it, which selects the bead itself. Shift+Home and Shift+End treat that strand as the head's, and anywhere they go on to the edge of the input when the edge of the strand would change nothing. When the head goes into a group of the layout that holds the anchor, whether from outside the bead or from a neighbouring slot, it lands on the side it comes from in the anchor's row or column: coming from the side, a column takes the child holding the anchor and a row its child nearest that side, at the near edge of the anchor's slot or the far edge of any other; coming from above or below, a row takes the child holding the anchor and a column its child nearest that side, at the most aligned gap. In a grid that's the anchor's row at the near end, or the anchor's column at the near row, which also undoes the Shift move that took the head out of the bead.

## Considered options

- **Moving the head gap by gap in every slot**: rejected because a press inside a sibling slot changes nothing the user can see.
- **Remembering where the head left the anchor's slot**, so Shift+Down then Shift+Up always lands where it started: rejected because a selection would hold more than an anchor and a head. Up and Down land at the nearest estimated position (ADR 0004), so that inverse holds only when the widths line up.

## Consequences

- `leftRightThroughColumns` doesn't apply while the head is in a slot other than the anchor's. (ADR 0014 replaced it with `arrowMovementStyle: "reading-order"`, which keeps the same exception.) Moving through columns would make a grid's rectangle jump to full width at the end of a row, and Shift+Up and Shift+Down already move vertically.
- Shift moves and plain moves can leave the head in different slots, not just different gaps.
- Shift+Left and Shift+Right put the caret at the far edge of a slot other than the anchor's: the end going right, the start going left. Its gap there doesn't change the range, and at the near edge the caret looked as if it trailed one slot behind. In the anchor's own slot the gap does change the range, so the near edge stays.
