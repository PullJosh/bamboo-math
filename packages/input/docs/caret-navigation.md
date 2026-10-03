# Caret navigation

How the caret moves in caret editing. Every rule here is derived from a bead type's layout (see ADR 0003), so none of it depends on a particular bead type. Open questions are in [open-questions.md](./open-questions.md).

## Testing

Navigation is a pure function over plain data: given the input's contents, the caret, a key, and the input's bead types and options, it returns the new contents and caret. Tests build contents with `bead()` and write caret paths out in full.

## Caret positions

The caret is always in a gap of some strand: before the first bead, between two beads, or after the last. It is never "on" a bead. A position is a path from the root strand (each step names a bead's index and one of its slots, including indexes into a slot array) plus the gap's index in the final strand.

## Entering a bead

A bead with no present slots, such as a character or an integral with both limits absent, is stepped over like a single character. Absent optional slots are never caret positions; making one present is an explicit editing command.

Otherwise the caret enters a slot chosen by these rules, applied recursively down the layout:

| Entering a…             | from the left         | from the right       |
| ----------------------- | --------------------- | -------------------- |
| row                     | first present child   | last present child   |
| column                  | first present child   | first present child  |
| grid, or column of rows | first row, first cell | first row, last cell |

Entering a slot from the left puts the caret at the start of its strand; from the right, at the end. Bead type authors cannot change these rules.

## Left and Right

A `rowArray` is a row of its items, and a `colArray` is a column of its items. A grid follows the same rules as a column whose children are rows.

- In a row, moving past the edge of one child goes to the next present child in that direction. Past the last one, the caret leaves the row.
- In a column, by default, moving past either edge of a child leaves the column. The input author can instead have Left/Right move through a column's children, top to bottom for Right and bottom to top for Left; this one option applies to every column in the input.
- Leaving a group continues the move in the enclosing group, as if from the group as a whole. Leaving the outermost group leaves the bead, to the gap beside it.

For example, in `row(col(upper, lower), body)`, moving Right from the end of `upper` leaves the column and enters `body`.

## Home and End

Home and End move to the start and end of the current strand. Pressing them when already there moves to the start and end of the root strand.

## Up and Down

- In a column, Up/Down moves to the nearest present child above or below. Rows do not handle Up/Down.
- If no enclosing group in the current bead handles the move, it passes to the enclosing bead's layout, and so on outward.
- If no bead has a slot in that direction, Up moves the caret to the start of the root strand and Down to the end.
- The caret lands at the end of the target strand. Geometry-based landing is deferred.
