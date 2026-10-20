import { bead } from "../../bead-type.js";
import { matrix, subsup } from "../../bead-types.js";
import { chars } from "../bead-types.js";
import { at, caret, inCell, inSlot, select } from "../scenarios.js";
import { editingGroup, press, typed } from "./scenario.js";

/** A one-row matrix with the given entries. */
function matrixRow(...entries: string[]) {
  return bead(
    matrix,
    {},
    { cells: [entries.map((text) => ({ entry: chars(text) }))] },
  );
}

/** A step into the entry of one cell of a one-row matrix at the root's start. */
const cell = (col: number) => inCell(0, "cells", 0, col, "entry");

const caretKey = { key: "^", shift: true };
const underscore = { key: "_", shift: true };

export const scriptScenarios = editingGroup("Scripts", [
  {
    name: "x_1^2 makes one subsup with both scripts",
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      press("x", { root: chars("x"), selection: caret(1) }),
      press(underscore, {
        root: [...chars("x"), bead(subsup, {}, { sub: [] })],
        selection: caret(0, inSlot(1, "sub")),
        announcement: {
          verbose: "script, subscript, blank",
          brief: "script, blank",
        },
      }),
      press("1", {
        root: [...chars("x"), bead(subsup, {}, { sub: chars("1") })],
        selection: caret(1, inSlot(1, "sub")),
        announcement: typed("1"),
      }),
      press("ArrowRight", { selection: caret(2) }),
      press(caretKey, {
        root: [...chars("x"), bead(subsup, {}, { sub: chars("1"), sup: [] })],
        selection: caret(0, inSlot(1, "sup")),
        announcement: {
          verbose: "script, superscript, blank",
          brief: "superscript, blank",
          superbrief: "sup, blank",
        },
      }),
      press("2", {
        root: [
          ...chars("x"),
          bead(subsup, {}, { sub: chars("1"), sup: chars("2") }),
        ],
        selection: caret(1, inSlot(1, "sup")),
      }),
    ],
  },
  {
    name: "_ right after a superscript adds a subscript to the same subsup",
    expression: "x^(2)",
    root: [...chars("x"), bead(subsup, {}, { sup: chars("2") })],
    start: caret(2),
    steps: [
      press(underscore, {
        root: [...chars("x"), bead(subsup, {}, { sup: chars("2"), sub: [] })],
        selection: caret(0, inSlot(1, "sub")),
      }),
    ],
  },
  {
    name: "^ after a subsup that has a superscript moves to the end of it",
    expression: "x^(23)",
    root: [...chars("x"), bead(subsup, {}, { sup: chars("23") })],
    start: caret(2),
    steps: [press(caretKey, { selection: caret(2, inSlot(1, "sup")) })],
  },
  {
    name: "^ just before a subsup merges into it",
    expression: "x_(1)",
    root: [...chars("x"), bead(subsup, {}, { sub: chars("1") })],
    start: caret(1),
    steps: [
      press(caretKey, {
        root: [...chars("x"), bead(subsup, {}, { sub: chars("1"), sup: [] })],
        selection: caret(0, inSlot(1, "sup")),
      }),
    ],
  },
  {
    name: "_ just before a subsup with a subscript moves to the end of it",
    expression: "x_(12)",
    root: [...chars("x"), bead(subsup, {}, { sub: chars("12") })],
    start: caret(1),
    steps: [press(underscore, { selection: caret(2, inSlot(1, "sub")) })],
  },
  {
    name: "^ inside a subscript nests a new subsup there",
    expression: "x_(n)",
    root: [...chars("x"), bead(subsup, {}, { sub: chars("n") })],
    start: caret(1, inSlot(1, "sub")),
    steps: [
      press(caretKey, {
        root: [
          ...chars("x"),
          bead(
            subsup,
            {},
            { sub: [...chars("n"), bead(subsup, {}, { sup: [] })] },
          ),
        ],
        selection: caret(0, inSlot(1, "sub"), inSlot(1, "sup")),
      }),
    ],
  },
  {
    name: "^ with nothing before the caret makes a new subsup",
    expression: "",
    root: [],
    start: caret(0),
    steps: [
      press(caretKey, {
        root: [bead(subsup, {}, { sup: [] })],
        selection: caret(0, inSlot(0, "sup")),
      }),
    ],
  },
  {
    name: "^ with a strand range keeps the selection as the base",
    expression: "a+bc",
    root: chars("a+bc"),
    start: select(at(2), at(4)),
    steps: [
      press(caretKey, {
        root: [...chars("a+bc"), bead(subsup, {}, { sup: [] })],
        selection: caret(0, inSlot(4, "sup")),
      }),
    ],
  },
  {
    name: "_ with a backwards strand range puts the subsup after its end",
    expression: "a+bc",
    root: chars("a+bc"),
    start: select(at(3), at(1)),
    steps: [
      press(underscore, {
        root: [...chars("a+b"), bead(subsup, {}, { sub: [] }), ...chars("c")],
        selection: caret(0, inSlot(3, "sub")),
      }),
    ],
  },
  {
    name: "^ with a slot range puts the subsup after the bead",
    expression: "[ a b ]",
    root: [matrixRow("a", "b")],
    start: select(at(0, cell(0)), at(1, cell(1))),
    steps: [
      press(caretKey, {
        root: [matrixRow("a", "b"), bead(subsup, {}, { sup: [] })],
        selection: caret(0, inSlot(1, "sup")),
      }),
    ],
  },
]);
