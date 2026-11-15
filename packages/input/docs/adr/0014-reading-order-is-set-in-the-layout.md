# Reading order is set in the layout

- **Status:** Accepted
- **Date:** 2026-10-12

Reading order used to be layout order, which is wrong wherever the top of a column is read last: subscripts, and the limits of sums, integrals and limits, are all read before what sits above them in MathSpeak, Nemeth and UEB. We redefined reading order as the order the math is written out on one line, and let each group of a layout say where its reading starts: `readFrom` is `"top"` or `"bottom"` on `col` and `colArray`, `"left"` or `"right"` on `row` and `rowArray`, and a corner on `grid`, which also takes `readBy: "rows" | "columns"`. Reading order is still computed from the layout alone, so it can't drift from it, and it never cuts across a layout's groups, which keeps slot ranges well defined. Reading order drives speech, braille, Tab, unwrap, Backspace and Delete between slots, the order of slots in a copied block, and selection direction. Up and Down stay spatial.

The same decision replaced the `leftRightThroughColumns` editing option with `arrowMovementStyle`. `"layout"`, the default, is the old default behavior. With `"reading-order"`, Left and Right walk every position in reading order, and Shift+Left and Shift+Right follow it out of the anchor's slot (with ADR 0006's exception for slots other than the anchor's). Moving through columns top to bottom matched `"reading-order"` everywhere except the columns read from the bottom, where it walked against what the user hears, so it was dropped.

## Considered options

- **A separate `readingOrder` array on the bead type**: rejected because it is a second source of truth that has to name every slot, has no clean way to order the inside of slot arrays and grids, and can interleave a layout's groups.
- **An order of children on each group**, such as `[1, 0]`: rejected because rows and columns have no names, so the order is a list of indexes. It would express orders that reversing can't, such as long division, which ADR 0003 already accepts as imperfect.
- **Speech and braille ordering slots themselves**: rejected because Tab, unwrap and Backspace would then disagree with what a screen reader user hears.

## Consequences

- A grid has eight reading orders, which need tests of their own.
- A layout can't express an order that interleaves its groups. Long division stays the known case to revisit (ADR 0003).
