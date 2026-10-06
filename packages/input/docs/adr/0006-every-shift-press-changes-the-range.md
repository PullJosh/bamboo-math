# Every Shift press changes the range

- **Status:** Accepted
- **Date:** 2026-10-06

ADR 0005 keeps the head out of beads off the anchor's path, but that alone still left presses that changed nothing: once Shift+Down took the head from a numerator into its denominator, the whole fraction was selected, and Shift+Left and Shift+Right then moved the head around inside the denominator without changing the range. So we made the rule general: with Shift held, every press changes the range, unless the move has nowhere to go (the edge of the input, or Up and Down that no column takes). While the head is in a different slot of a bead from the anchor, its gap there doesn't matter to the range, so Shift moves take it from slot to slot instead of gap to gap, Left and Right along rows and Up and Down along columns, as far as it takes to change the range (a slot array is covered by whole items, so the next slot can already be covered). Past the last slot that way, Left and Right go out into the strand that holds the bead, to the nearest gap that changes the range: beside the bead if it wasn't wholly selected, or past the next bead if it was. Shift+Home and Shift+End treat that strand as the head's, and anywhere they go on to the edge of the input when the edge of the strand would change nothing. And when the head goes into the bead that holds the anchor from outside, it goes into the slot on the anchor's path, so the press both changes the range and undoes the Shift move that left that slot.

## Considered options

- **Moving the head gap by gap in every slot**: rejected because a press inside a sibling slot changes nothing the user can see.
- **Remembering where the head left the anchor's slot**, so Shift+Down then Shift+Up always lands where it started: rejected because a selection would hold more than an anchor and a head. Up and Down land at the nearest estimated position (ADR 0004), so that inverse holds only when the widths line up.

## Consequences

- `leftRightThroughColumns` doesn't apply while the head is in a slot other than the anchor's. Moving through columns would make a grid's rectangle jump to full width at the end of a row, and Shift+Up and Shift+Down already move vertically.
- Shift moves and plain moves can leave the head in different slots, not just different gaps.
