import { bead } from "../../bead-type.js";
import { fraction, matrix, subsup } from "../../bead-types.js";
import { chars } from "../bead-types.js";
import { at, caret, inCell, inSlot, select } from "../scenarios.js";
import { editingGroup, press, type StepPress } from "./scenario.js";

// Review commands (#76): Alt+Shift+letter, Option+Shift+letter on a Mac,
// matched by the physical key. Each reads part of the input without changing
// it.

/** Alt+Shift and a letter, by its physical key, as `code` names it. */
function review(letter: string): StepPress {
  return { key: letter, code: `Key${letter}`, alt: true, shift: true };
}

const readAll = review("R");
const whereAmI = review("W");
const readSlot = review("C");
const readSelection = review("E");
const cycleVerbosity = review("V");

/** y = x/2, with the fraction at index 2. */
const yEquals = [
  ...chars("y="),
  bead(fraction, {}, { numerator: chars("x"), denominator: chars("2") }),
];
/** The fraction's numerator and denominator selected, in y = x/2. */
const fractionSlots = select(
  at(0, inSlot(2, "numerator")),
  at(1, inSlot(2, "denominator")),
);
/** A position in a cell of the matrix `abcd`. */
const cell = (row: number, col: number, gap = 0) =>
  at(gap, inCell(0, "cells", row, col, "entry"));

/** 1/(2^x), a superscript in a fraction's denominator. */
const nested = [
  bead(
    fraction,
    {},
    {
      numerator: chars("1"),
      denominator: [...chars("2"), bead(subsup, {}, { sup: chars("x") })],
    },
  ),
];
const inSup = [inSlot(0, "denominator"), inSlot(1, "sup")] as const;

/** A 2 by 2 matrix of a, b; c, d. */
const abcd = [
  bead(
    matrix,
    {},
    {
      cells: [
        [{ entry: chars("a") }, { entry: chars("b") }],
        [{ entry: chars("c") }, { entry: chars("d") }],
      ],
    },
  ),
];

export const reviewScenarios = editingGroup("Review commands", [
  ...editingGroup("Read all", [
    {
      name: "reads the whole expression, wherever the caret is",
      screenReader: true,
      expression: "1/(2^x)",
      root: nested,
      start: caret(1, ...inSup),
      steps: [
        press(readAll, {
          selection: caret(1, ...inSup),
          announcement: {
            verbose:
              "StartFraction 1 Over 2 Superscript x Baseline EndFraction",
            brief: "StartFrac 1 Over 2 Sup x Base EndFrac",
            superbrief: "Frac 1 Over 2 Sup x Base EndFrac",
          },
        }),
      ],
    },
  ]),
  ...editingGroup("Where am I", [
    {
      name: "names the slots the caret is in from the outside in, then its neighbors",
      screenReader: true,
      expression: "1/(2^x|)",
      root: nested,
      start: caret(1, ...inSup),
      steps: [
        press(whereAmI, {
          selection: caret(1, ...inSup),
          announcement: {
            verbose: "fraction, denominator; superscript; after x",
            brief: "denominator; superscript; after x",
            superbrief: "den; sup; after x",
          },
        }),
      ],
    },
    {
      name: "says what the caret is between",
      expression: "2|x",
      root: chars("2x"),
      start: caret(1),
      steps: [
        press(whereAmI, {
          selection: caret(1),
          announcement: "between 2 and x",
        }),
      ],
    },
    {
      name: "at the edges of the root, says start or end",
      expression: "|2x",
      root: chars("2x"),
      start: caret(0),
      steps: [
        press(whereAmI, { selection: caret(0), announcement: "start" }),
        press("End", { selection: caret(2) }),
        press(whereAmI, { selection: caret(2), announcement: "end" }),
      ],
    },
    {
      name: "in an empty root, says blank",
      expression: "|",
      root: [],
      start: caret(0),
      steps: [press(whereAmI, { selection: caret(0), announcement: "blank" })],
    },
    {
      name: "at the start of a slot, says so",
      expression: "1/(2^|x)",
      root: nested,
      start: caret(0, ...inSup),
      steps: [
        press(whereAmI, {
          selection: caret(0, ...inSup),
          announcement: {
            verbose: "fraction, denominator; start of superscript",
            brief: "denominator; start of superscript",
            superbrief: "den; start of sup",
          },
        }),
      ],
    },
    {
      name: "in an empty slot, says blank",
      expression: "1/(2^|)",
      root: [
        bead(
          fraction,
          {},
          {
            numerator: chars("1"),
            denominator: [...chars("2"), bead(subsup, {}, { sup: [] })],
          },
        ),
      ],
      start: caret(0, ...inSup),
      steps: [
        press(whereAmI, {
          selection: caret(0, ...inSup),
          announcement: {
            verbose: "fraction, denominator; superscript, blank",
            brief: "denominator; superscript, blank",
            superbrief: "den; sup, blank",
          },
        }),
      ],
    },
    {
      name: "in a grid, names the cell",
      expression: "[a, b; c|, d]",
      root: abcd,
      start: caret(1, inCell(0, "cells", 1, 0, "entry")),
      steps: [
        press(whereAmI, {
          selection: caret(1, inCell(0, "cells", 1, 0, "entry")),
          announcement: {
            verbose: "matrix, row 2, column 1; after c",
            brief: "row 2, column 1; after c",
          },
        }),
      ],
    },
    {
      name: "describes only the head of a selection",
      expression: "2[x|]",
      root: chars("2x"),
      start: select(at(1), at(2)),
      steps: [
        press(whereAmI, {
          selection: select(at(1), at(2)),
          announcement: "end",
        }),
      ],
    },
  ]),
  ...editingGroup("Read slot", [
    {
      name: "says the slot's name, then its contents",
      screenReader: true,
      expression: "1/(2|^x)",
      root: nested,
      start: caret(1, inSlot(0, "denominator")),
      steps: [
        press(readSlot, {
          selection: caret(1, inSlot(0, "denominator")),
          announcement: {
            verbose: "denominator, 2 Superscript x",
            brief: "denominator, 2 Sup x",
            superbrief: "den, 2 Sup x",
          },
        }),
      ],
    },
    {
      name: "says blank for an empty slot",
      expression: "(1)/(|)",
      root: [bead(fraction, {}, { numerator: chars("1") })],
      start: caret(0, inSlot(0, "denominator")),
      steps: [
        press(readSlot, {
          selection: caret(0, inSlot(0, "denominator")),
          announcement: {
            verbose: "denominator, blank",
            superbrief: "den, blank",
          },
        }),
      ],
    },
    {
      name: "in the root strand, reads everything",
      expression: "x+1|",
      root: chars("x+1"),
      start: caret(3),
      steps: [
        press(readSlot, { selection: caret(3), announcement: "x plus 1" }),
      ],
    },
    {
      name: "with a strand range, reads the slot the range is in",
      expression: "([a]b)/(c)",
      root: [
        bead(fraction, {}, { numerator: chars("ab"), denominator: chars("c") }),
      ],
      start: select(
        at(0, inSlot(0, "numerator")),
        at(1, inSlot(0, "numerator")),
      ),
      steps: [
        press(readSlot, {
          selection: select(
            at(0, inSlot(0, "numerator")),
            at(1, inSlot(0, "numerator")),
          ),
          announcement: { verbose: "numerator, a b", superbrief: "num, a b" },
        }),
      ],
    },
    {
      name: "with a slot range, reads the bead whose slots are selected",
      expression: "y = [x/2]",
      root: yEquals,
      start: fractionSlots,
      steps: [
        press(readSlot, {
          selection: fractionSlots,
          announcement: {
            verbose: "StartFraction x Over 2 EndFraction",
            brief: "StartFrac x Over 2 EndFrac",
            superbrief: "Frac x Over 2 EndFrac",
          },
        }),
      ],
    },
    {
      name: "in a grid, names the cell",
      expression: "[a, b|; c, d]",
      root: abcd,
      start: select(cell(0, 1, 1), cell(0, 1, 1)),
      steps: [
        press(readSlot, {
          selection: select(cell(0, 1, 1), cell(0, 1, 1)),
          announcement: "row 1, column 2, b",
        }),
      ],
    },
  ]),
  ...editingGroup("Read selection", [
    {
      name: "says nothing selected for a caret",
      expression: "x|",
      root: chars("x"),
      start: caret(1),
      steps: [
        press(readSelection, {
          selection: caret(1),
          announcement: "nothing selected",
        }),
      ],
    },
    {
      name: "reads a strand range's contents",
      screenReader: true,
      expression: "[x+]1",
      root: chars("x+1"),
      start: select(at(2), at(0)),
      steps: [
        press(readSelection, {
          selection: select(at(2), at(0)),
          announcement: "x plus",
        }),
      ],
    },
    {
      name: "reads a slot range slot by slot",
      expression: "y = [x/2]",
      root: yEquals,
      start: fractionSlots,
      steps: [
        press(readSelection, {
          selection: fractionSlots,
          announcement: {
            verbose: "numerator, x; denominator, 2",
            superbrief: "num, x; den, 2",
          },
        }),
      ],
    },
    {
      name: "reads a grid block row by row",
      expression: "[[a, b; c, d]]",
      root: abcd,
      start: select(cell(0, 0), cell(1, 1, 1)),
      steps: [
        press(readSelection, {
          selection: select(cell(0, 0), cell(1, 1, 1)),
          announcement: {
            verbose:
              "2 by 2 block, row 1, column 1, a; row 1, column 2, b; row 2, column 1, c; row 2, column 2, d",
            brief: "2 by 2 block, row 1: a, b; row 2: c, d",
            superbrief: "row 1: a, b; row 2: c, d",
          },
        }),
      ],
    },
    {
      name: "a single-row block drops the row words",
      expression: "[a, b; [c, d]]",
      root: abcd,
      start: select(cell(1, 0), cell(1, 1, 1)),
      steps: [
        press(readSelection, {
          selection: select(cell(1, 0), cell(1, 1, 1)),
          announcement: {
            verbose: "1 by 2 block, column 1, c; column 2, d",
            brief: "1 by 2 block, c, d",
            superbrief: "c, d",
          },
        }),
      ],
    },
    {
      name: "a single-column block names each row",
      expression: "[[a], b; [c], d]",
      root: abcd,
      start: select(cell(0, 0), cell(1, 0, 1)),
      steps: [
        press(readSelection, {
          selection: select(cell(0, 0), cell(1, 0, 1)),
          announcement: {
            verbose: "2 by 1 block, row 1, a; row 2, c",
            superbrief: "row 1, a; row 2, c",
          },
        }),
      ],
    },
  ]),
  ...editingGroup("Cycle verbosity", [
    {
      name: "goes to the next verbosity, round again, and says the new one",
      expression: "x",
      root: chars("x"),
      start: caret(1),
      steps: [
        press(cycleVerbosity, {
          selection: caret(1),
          announcement: {
            verbose: "brief",
            brief: "superbrief",
            superbrief: "verbose",
          },
        }),
      ],
    },
  ]),
]);
