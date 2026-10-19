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
      expression: "1/(2^x|)",
      root: nested,
      start: caret(1, ...inSup),
      steps: [
        press(whereAmI, {
          selection: caret(1, ...inSup),
          announcement: {
            verbose: "fraction, denominator; script, superscript; after x",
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
            verbose: "fraction, denominator; script, start of superscript",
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
            verbose: "fraction, denominator; script, superscript, blank",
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
]);
