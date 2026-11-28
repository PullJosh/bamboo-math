import { bead, matrix } from "@math-libraries/strands";
import { type SlotAddressOf } from "../../strand-helpers.js";
import { defineBead } from "../../define-bead.js";
import { beside, cells, mark } from "../../drawing.js";
import { definePlugin } from "../../plugin.js";
import { ordinal, readSlot, type Speech } from "../../reading.js";
import { renderSlot } from "../../renderer.js";
import { structuresSection } from "../../shortcuts.js";
import { defineShorthand, type Shorthand } from "../../shorthand.js";

// The `matrices` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `matrices.css`, beside it.

/** How a structure shorthand describes itself for the help screen. */
const structure = (name: string) => ({ name, section: structuresSection });

/**
 * Draws a grid of entries between square brackets.
 *
 * Reads a matrix as MathSpeak does, naming every row and every column:
 * "Start 2 By 2 Matrix 1st Row 1st Column a 2nd Column b 2nd Row 1st Column
 * c 2nd Column d EndMatrix"; superbrief drops "Start". Column labels are
 * never dropped, even for simple cells. A cell never ends with "Baseline".
 */
export const matrixBead = defineBead({
  ...matrix,
  render: ({ slots }) => {
    const { rows, cols } = slots.cells;
    const entries = Array.from({ length: rows * cols }, (_, i) =>
      renderSlot(
        {
          array: "cells",
          row: Math.floor(i / cols),
          col: i % cols,
          slot: "entry",
        },
        { class: "math-matrix-entry" },
      ),
    );
    return beside(
      [
        mark("["),
        cells(entries, { columns: cols, class: "math-matrix-cells" }),
        mark("]"),
      ],
      { class: "math-matrix" },
    );
  },
  read: {
    name: "matrix",
    slots: { entry: { name: "entry", short: "entry" } },
    arrays: { cells: { item: "cell" } },
    speech: ({ slots }, { verbosity }) => {
      const rows = slots.cells;
      const size = `${rows.length} By ${rows[0]?.length ?? 0} Matrix`;
      const speech: Speech<SlotAddressOf<typeof matrix.layout>>[number][] = [
        verbosity === "superbrief" ? size : `Start ${size}`,
      ];
      rows.forEach((rowCells, row) => {
        speech.push(`${ordinal(row + 1)} Row`);
        rowCells.forEach((_, col) => {
          speech.push(
            `${ordinal(col + 1)} Column`,
            readSlot(
              { array: "cells", row, col, slot: "entry" },
              { cell: true },
            ),
          );
        });
      });
      speech.push("EndMatrix");
      return speech;
    },
  },
});

/**
 * AI-GENERATED DESCRIPTION: The shorthands for matrices: `matrix` makes an
 * empty 2 by 2 matrix and `[]` an empty 1 by 1 matrix, each with the caret
 * in the top-left entry.
 *
 * A matrix grows with the keys in {@link slotArrayKeyHandlers}.
 */
export const matrixShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "matrix",
    help: structure("2 by 2 matrix"),
    replace: () => [
      bead(
        matrix,
        {},
        {
          cells: [0, 1].map(() => [0, 1].map(() => ({ entry: [] }))),
        },
      ),
    ],
    caret: {
      path: [{ bead: 0, array: "cells", row: 0, col: 0, slot: "entry" }],
      gap: 0,
    },
  }),
  defineShorthand({
    match: "[]",
    help: structure("1 by 1 matrix"),
    replace: () => [
      bead(
        matrix,
        {},
        {
          cells: [[{ entry: [] }]],
        },
      ),
    ],
    caret: {
      path: [{ bead: 0, array: "cells", row: 0, col: 0, slot: "entry" }],
      gap: 0,
    },
  }),
];

/**
 * AI-GENERATED DESCRIPTION: The plugin that brings the matrix bead type and
 * the `matrix` and `[]` shorthands that make one.
 *
 * A matrix is drawn as a grid between square brackets, and read as MathSpeak
 * does, naming every row and column: "Start 2 By 2 Matrix 1st Row 1st Column
 * a 2nd Column b …". Its styles are in
 * `@math-libraries/input/dom/matrices.css`. To resize a matrix by dragging,
 * add {@link matrixResizing} too.
 */
export const matrices = definePlugin("matrices", () => ({
  beads: [matrixBead],
  shorthands: matrixShorthands,
}));
