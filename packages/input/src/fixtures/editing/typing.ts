import { bead } from "../../bead-type.js";
import { char, fraction, matrix } from "../../bead-types.js";
import { chars } from "../bead-types.js";
import { at, caret, inCell, inSlot, select } from "../scenarios.js";
import { editingGroup, press, typed } from "./scenario.js";

/** A 2×2 matrix with the given entries, row by row. */
function matrix2(a: string, b: string, c: string, d: string) {
  return bead(
    matrix,
    {},
    {
      cells: [
        [{ entry: chars(a) }, { entry: chars(b) }],
        [{ entry: chars(c) }, { entry: chars(d) }],
      ],
    },
  );
}

/** A step into the entry of one cell of a matrix at the start of the root. */
const cell = (row: number, col: number) =>
  inCell(0, "cells", row, col, "entry");

export const typingScenarios = editingGroup("Typing", [
  ...editingGroup("Characters", [
    {
      name: "A letter types at the caret",
      screenReader: true,
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        press("x", {
          root: chars("x"),
          selection: caret(1),
          announcement: typed("x"),
        }),
      ],
    },
    {
      name: "Characters type one after another in the middle of a strand",
      expression: "ab",
      root: chars("ab"),
      start: caret(1),
      steps: [
        press("x", { root: chars("axb"), selection: caret(2) }),
        press("(", { root: chars("ax(b"), selection: caret(3) }),
        press(")", { root: chars("ax()b"), selection: caret(4) }),
      ],
    },
    {
      name: "Shift+letter types a capital",
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        press(
          { key: "A", shift: true },
          {
            root: chars("A"),
            selection: caret(1),
            announcement: typed("cap A"),
          },
        ),
      ],
    },
    {
      name: "Option+P on a Mac types π",
      expression: "",
      root: [],
      platform: "mac",
      start: caret(0),
      steps: [
        press(
          { key: "π", alt: true },
          { root: chars("π"), selection: caret(1) },
        ),
      ],
    },
    {
      name: "AltGr (Ctrl+Alt) characters type",
      expression: "",
      root: [],
      platform: "other",
      start: caret(0),
      steps: [
        press(
          { key: "@", ctrl: true, alt: true },
          { root: chars("@"), selection: caret(1) },
        ),
        press(
          { key: "€", ctrl: true, alt: true },
          { root: chars("@€"), selection: caret(2) },
        ),
      ],
    },
    {
      name: "A typed symbol is said by its name, as it's read",
      expression: "x",
      root: chars("x"),
      start: caret(1),
      steps: [
        press("-", {
          root: chars("x-"),
          selection: caret(2),
          announcement: typed("minus"),
        }),
        press("<", {
          root: chars("x-<"),
          selection: caret(3),
          announcement: typed("less than"),
        }),
      ],
    },
    {
      name: "* types a dot operator",
      expression: "2",
      root: chars("2"),
      start: caret(1),
      steps: [
        press(
          { key: "*", shift: true },
          { root: chars("2⋅"), selection: caret(2) },
        ),
      ],
    },
    {
      name: "An emoji with a skin tone types as one char",
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        press("👍🏽", {
          root: [bead(char, { value: "👍🏽" })],
          selection: caret(1),
        }),
      ],
    },
    {
      name: "A letter with a combining accent types as one char",
      expression: "",
      root: [],
      start: caret(0),
      steps: [
        press("é", {
          root: [bead(char, { value: "é" })],
          selection: caret(1),
        }),
      ],
    },
    {
      name: "A character types into the slot the caret is in",
      expression: "(a)/()",
      root: [bead(fraction, {}, { numerator: chars("a") })],
      start: caret(0, inSlot(0, "denominator")),
      steps: [
        press("2", {
          root: [
            bead(
              fraction,
              {},
              { numerator: chars("a"), denominator: chars("2") },
            ),
          ],
          selection: caret(1, inSlot(0, "denominator")),
        }),
      ],
    },
  ]),
  ...editingGroup("Building structure", [
    {
      name: "A comma in a matrix cell adds a column, said on every platform",
      expression: "[ a b ; c d ]",
      root: [matrix2("a", "b", "c", "d")],
      start: caret(1, cell(0, 1)),
      steps: [
        press(",", {
          root: [
            bead(
              matrix,
              {},
              {
                cells: [
                  [{ entry: chars("a") }, { entry: chars("b") }, { entry: [] }],
                  [{ entry: chars("c") }, { entry: chars("d") }, { entry: [] }],
                ],
              },
            ),
          ],
          selection: caret(0, cell(0, 2)),
          announcement: {
            verbose: "matrix, row 1, column 3, blank",
            brief: "row 1, column 3, blank",
          },
        }),
      ],
    },
  ]),
  ...editingGroup("Over a selection", [
    {
      name: "Typing over a strand range replaces the beads it covers",
      expression: "abcd",
      root: chars("abcd"),
      start: select(at(3), at(1)),
      steps: [
        press("x", {
          root: chars("axd"),
          selection: caret(2),
          announcement: typed("x"),
        }),
      ],
    },
    {
      name: "Typing over a strand range replaces a bead the head is inside",
      expression: "a (b)/(c) d",
      root: [
        ...chars("a"),
        bead(fraction, {}, { numerator: chars("b"), denominator: chars("c") }),
        ...chars("d"),
      ],
      start: select(at(0), at(1, inSlot(1, "numerator"))),
      steps: [press("x", { root: chars("xd"), selection: caret(1) })],
    },
    {
      name: "Typing over a slot range clears its slots and types into the first",
      expression: "[ a b ; c d ]",
      root: [matrix2("a", "b", "c", "d")],
      start: select(at(1, cell(0, 0)), at(1, cell(0, 1))),
      steps: [
        press("x", {
          root: [matrix2("x", "", "c", "d")],
          selection: caret(1, cell(0, 0)),
          announcement: typed("x"),
        }),
      ],
    },
    {
      name: "Typing over a slot range selected backwards types into its first slot in reading order",
      expression: "[ a b ; c d ]",
      root: [matrix2("a", "b", "c", "d")],
      start: select(at(0, cell(1, 1)), at(0, cell(0, 0))),
      steps: [
        press("x", {
          root: [matrix2("x", "", "", "")],
          selection: caret(1, cell(0, 0)),
        }),
      ],
    },
  ]),
]);
