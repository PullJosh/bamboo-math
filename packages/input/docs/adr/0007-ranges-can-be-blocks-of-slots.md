# Ranges can be blocks of slots

- **Status:** Accepted
- **Date:** 2026-10-06

A range used to always be a run of one strand, so a selection whose anchor and head were in different slots of a bead covered that whole bead. That made it impossible to select one row or column of a matrix, or a rectangle of its cells. Now, when the anchor and head are in different slots of one bead, the range is a slot range: the run of children from the anchor's slot to the head's in the deepest row, column, grid or slot array of the bead's layout that holds both. A row or column gives a run, a grid a rectangle, and a slot array whole items. A slot range can cover every present slot of the bead, and that is a different state from selecting the bead itself, which takes the head outside the bead into the strand that holds it. A slot range holds the covered slots' addresses in reading order rather than its group and coordinates, since drawing and later editing act on the slots themselves. Its direction is spatial, for each axis its group has, where a strand range's direction stays reading order.

## Considered options

- **Treating a slot range over every present slot as the bead itself**: tried first, and rejected after using it. Selecting all of a bead's slots from inside and selecting the bead from outside are different things to the user, and merging them made Shift moves skip a state.
- **Treating a column of slot arrays whose items are rows as a grid**, so a piecewise function's conditions could be selected on their own: rejected for now, because it needs rules for templates of every other shape. A real grid already covers selecting a column of a matrix.
- **Going up to the enclosing group once a run covers all of a group**, so long division's divisor and dividend would count as the row that holds them and widen further: rejected because there was no clear place for it to stop short of the whole bead.
- **Keeping a reading-order direction on slot ranges**: rejected because on a grid it contradicts what the user sees, such as calling a selection from the bottom left to the top right "right to left".
