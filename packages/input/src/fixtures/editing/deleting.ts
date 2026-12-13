import {
  bead,
  fraction,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  system,
} from "@math-libraries/strands";
import { chars, piecewiseOptionalCond } from "../bead-types.js";
import { at, caret, inCell, inItem, inSlot, select } from "../scenarios.js";
import { editingGroup, press } from "./scenario.js";

/** A fraction with the given numerator and denominator. */
function frac(numerator: string, denominator: string) {
  return bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );
}

/** A matrix with the given entries, one string per cell, row by row. */
function mat(...rows: string[][]) {
  return bead(
    matrix,
    {},
    { cells: rows.map((r) => r.map((entry) => ({ entry: chars(entry) }))) },
  );
}

/** A piecewise function with the given cases, each a value and a condition. */
function cases(...items: [string, string][]) {
  return bead(
    piecewise,
    { separator: "," },
    {
      cases: items.map(([value, condition]) => ({
        value: chars(value),
        condition: chars(condition),
      })),
    },
  );
}

/** A system with the given equations. */
function equations(...items: string[]) {
  return bead(
    system,
    {},
    { equations: items.map((equation) => ({ equation: chars(equation) })) },
  );
}

/** A step into the entry of one cell of a matrix at index `beadIndex`. */
const cell = (beadIndex: number, row: number, col: number) =>
  inCell(beadIndex, "cells", row, col, "entry");

/** A subsup with the given scripts, where `null` leaves a script out. */
function scripts(sup: string | null, sub: string | null) {
  return bead(
    subsup,
    {},
    {
      sup: sup === null ? null : chars(sup),
      sub: sub === null ? null : chars(sub),
    },
  );
}

/** A radical with the given index, or none, and radicand. */
function root(index: string | null, radicand: string) {
  return bead(
    radical,
    {},
    { index: index === null ? null : chars(index), radicand: chars(radicand) },
  );
}

const sup = (beadIndex: number) => inSlot(beadIndex, "sup");
const sub = (beadIndex: number) => inSlot(beadIndex, "sub");
const num = (beadIndex: number) => inSlot(beadIndex, "numerator");
const den = (beadIndex: number) => inSlot(beadIndex, "denominator");

export const deletingScenarios = editingGroup("Backspace and Delete", [
  ...editingGroup("Beside a char", [
    {
      name: "Backspace deletes the char before the caret",
      expression: "abc",
      root: chars("abc"),
      start: caret(2),
      steps: [
        press("Backspace", {
          root: chars("ac"),
          selection: caret(1),
          announcement: { verbose: "b deleted", brief: "b" },
        }),
      ],
    },
    {
      name: "Delete deletes the char after the caret",
      expression: "abc",
      root: chars("abc"),
      start: caret(1),
      steps: [
        press("Delete", {
          root: chars("ac"),
          selection: caret(1),
          announcement: { verbose: "b deleted", brief: "b" },
        }),
      ],
    },
    {
      name: "Backspace at the start of the input says start",
      expression: "ab",
      root: chars("ab"),
      start: caret(0),
      steps: [
        press("Backspace", { selection: caret(0), announcement: "start" }),
      ],
    },
    {
      name: "Delete at the end of the input says end",
      expression: "ab",
      root: chars("ab"),
      start: caret(2),
      steps: [press("Delete", { selection: caret(2), announcement: "end" })],
    },
    {
      name: "In delete mode, Backspace deletes the char before the caret",
      expression: "abc",
      root: chars("abc"),
      preferences: { backspaceAndDelete: "delete" },
      start: caret(2),
      steps: [
        press("Backspace", {
          root: chars("ac"),
          selection: caret(1),
          announcement: { verbose: "b deleted", brief: "b" },
        }),
      ],
    },
  ]),
  ...editingGroup("With a selection", [
    {
      name: "Backspace on a selection says what it deleted, read as math",
      expression: "x+1",
      root: chars("x+1"),
      start: select(at(0), at(3)),
      steps: [
        press("Backspace", {
          root: [],
          selection: caret(0),
          announcement: { verbose: "x plus 1 deleted", brief: "x plus 1" },
        }),
      ],
    },
    {
      name: "In delete mode, Delete deletes the beads a strand range covers",
      expression: "abcd",
      root: chars("abcd"),
      preferences: { backspaceAndDelete: "delete" },
      start: select(at(1), at(3)),
      steps: [press("Delete", { root: chars("ad"), selection: caret(1) })],
    },
    {
      name: "Backspace deletes the beads a strand range covers",
      expression: "abcd",
      root: chars("abcd"),
      start: select(at(3), at(1)),
      steps: [
        press("Backspace", {
          root: chars("ad"),
          selection: caret(1),
          announcement: { verbose: "b c deleted", brief: "b c" },
        }),
      ],
    },
    {
      name: "Delete deletes a bead the head is inside",
      expression: "a (b)/(c) d",
      root: [...chars("a"), frac("b", "c"), ...chars("d")],
      start: select(at(0), at(1, num(1))),
      steps: [
        press("Delete", {
          root: chars("d"),
          selection: caret(0),
          announcement: {
            verbose: "a StartFraction b Over c EndFraction deleted",
            brief: "a StartFrac b Over c EndFrac",
            superbrief: "a Frac b Over c EndFrac",
          },
        }),
      ],
    },
    {
      name: "In delete mode, Backspace empties the slots a slot range covers",
      expression: "[ a b ; c d ]",
      root: [mat(["a", "b"], ["c", "d"])],
      preferences: { backspaceAndDelete: "delete" },
      start: select(at(1, cell(0, 0, 0)), at(1, cell(0, 0, 1))),
      steps: [
        press("Backspace", {
          root: [mat(["", ""], ["c", "d"])],
          selection: caret(0, cell(0, 0, 0)),
          announcement: { verbose: "a, b deleted", brief: "a, b" },
        }),
      ],
    },
  ]),
  ...editingGroup("Beside a bead with slots", [
    {
      name: "In move mode, Backspace after a fraction enters the end of its denominator",
      expression: "a (b)/(cd)",
      root: [...chars("a"), frac("b", "cd")],
      preferences: { backspaceAndDelete: "move" },
      start: caret(2),
      steps: [
        press("Backspace", {
          selection: caret(2, den(1)),
          announcement: {
            verbose: "fraction, denominator",
            brief: "denominator",
            superbrief: "den",
          },
        }),
      ],
    },
    {
      name: "In move mode, Delete before a fraction enters the start of its numerator",
      expression: "(bc)/(d) e",
      root: [frac("bc", "d"), ...chars("e")],
      preferences: { backspaceAndDelete: "move" },
      start: caret(0),
      steps: [
        press("Delete", {
          selection: caret(0, num(0)),
          announcement: {
            verbose: "fraction, numerator",
            brief: "numerator",
            superbrief: "num",
          },
        }),
      ],
    },
    {
      name: "In delete mode, Backspace after a fraction deletes it, reading it whole",
      expression: "a (b)/(c)",
      root: [...chars("a"), frac("b", "c")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(2),
      steps: [
        press("Backspace", {
          root: chars("a"),
          selection: caret(1),
          announcement: {
            verbose: "StartFraction b Over c EndFraction deleted",
            brief: "StartFrac b Over c EndFrac",
            superbrief: "Frac b Over c EndFrac",
          },
        }),
      ],
    },
    {
      name: "In delete mode, Delete before a fraction deletes it",
      expression: "(b)/(c) e",
      root: [frac("b", "c"), ...chars("e")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0),
      steps: [press("Delete", { root: chars("e"), selection: caret(0) })],
    },
    {
      name: "Backspace after a fraction whose slots are all empty deletes it",
      expression: "a ()/()",
      root: [...chars("a"), frac("", "")],
      start: caret(2),
      steps: [
        press("Backspace", {
          root: chars("a"),
          selection: caret(1),
          announcement: { verbose: "fraction deleted", brief: "fraction" },
        }),
      ],
    },
    {
      name: "Delete before a fraction whose slots are all empty deletes it",
      expression: "()/() a",
      root: [frac("", ""), ...chars("a")],
      start: caret(0),
      steps: [press("Delete", { root: chars("a"), selection: caret(0) })],
    },
  ]),
  ...editingGroup("At the edge of a slot", [
    {
      name: "In move mode, Backspace at the start of a denominator moves to the end of the numerator",
      expression: "a (bc)/(d) e",
      root: [...chars("a"), frac("bc", "d"), ...chars("e")],
      preferences: { backspaceAndDelete: "move" },
      start: caret(0, den(1)),
      steps: [
        press("Backspace", {
          selection: caret(2, num(1)),
          announcement: { verbose: "numerator", superbrief: "num" },
        }),
      ],
    },
    {
      name: "In move mode, Delete at the end of a numerator moves to the start of the denominator",
      expression: "a (b)/(cd) e",
      root: [...chars("a"), frac("b", "cd"), ...chars("e")],
      preferences: { backspaceAndDelete: "move" },
      start: caret(1, num(1)),
      steps: [press("Delete", { selection: caret(0, den(1)) })],
    },
    {
      name: "In move mode, Backspace at the start of a non-empty numerator moves out before the fraction",
      expression: "a (b)/(c) e",
      root: [...chars("a"), frac("b", "c"), ...chars("e")],
      preferences: { backspaceAndDelete: "move" },
      start: caret(0, num(1)),
      steps: [
        press("Backspace", {
          selection: caret(1),
          announcement: { verbose: "out of fraction", superbrief: "out" },
        }),
      ],
    },
    {
      name: "In move mode, Delete at the end of a non-empty denominator moves out after the fraction",
      expression: "a (b)/(c) e",
      root: [...chars("a"), frac("b", "c"), ...chars("e")],
      preferences: { backspaceAndDelete: "move" },
      start: caret(1, den(1)),
      steps: [press("Delete", { selection: caret(2) })],
    },
    {
      name: "In move mode, Backspace in an empty numerator over a non-empty denominator moves out before the fraction",
      expression: "a ()/(c)",
      root: [...chars("a"), frac("", "c")],
      preferences: { backspaceAndDelete: "move" },
      start: caret(0, num(1)),
      steps: [press("Backspace", { selection: caret(1) })],
    },
    {
      name: "In move mode, Backspace at the start of a slot steps back through a fraction and out of it",
      expression: "(a)/(b)",
      root: [frac("a", "b")],
      preferences: { backspaceAndDelete: "move" },
      start: caret(1),
      steps: [
        press("Backspace", {
          selection: caret(1, den(0)),
          announcement: {
            verbose: "fraction, denominator",
            brief: "denominator",
            superbrief: "den",
          },
        }),
        press("Backspace", {
          root: [frac("a", "")],
          selection: caret(0, den(0)),
          announcement: { verbose: "b deleted", brief: "b" },
        }),
        press("Backspace", {
          selection: caret(1, num(0)),
          announcement: { verbose: "numerator", superbrief: "num" },
        }),
        press("Backspace", {
          root: [frac("", "")],
          selection: caret(0, num(0)),
          announcement: { verbose: "a deleted", brief: "a" },
        }),
        press("Backspace", {
          root: [],
          selection: caret(0),
          announcement: { verbose: "fraction deleted", brief: "fraction" },
        }),
      ],
    },
    {
      name: "In delete mode, Backspace at the start of a denominator unwraps the fraction",
      expression: "a (bc)/(d) e",
      root: [...chars("a"), frac("bc", "d"), ...chars("e")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0, den(1)),
      steps: [
        press("Backspace", {
          root: chars("abcde"),
          selection: caret(3),
          announcement: {
            verbose: "fraction removed, contents kept",
            brief: "removed fraction",
          },
        }),
      ],
    },
    {
      name: "In delete mode, Backspace at the start of a numerator unwraps the fraction",
      expression: "a (bc)/(d) e",
      root: [...chars("a"), frac("bc", "d"), ...chars("e")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0, num(1)),
      steps: [
        press("Backspace", { root: chars("abcde"), selection: caret(1) }),
      ],
    },
    {
      name: "In delete mode, Delete at the end of a numerator unwraps the fraction",
      expression: "a (bc)/(d) e",
      root: [...chars("a"), frac("bc", "d"), ...chars("e")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(2, num(1)),
      steps: [press("Delete", { root: chars("abcde"), selection: caret(3) })],
    },
    {
      name: "In delete mode, Delete at the end of a denominator unwraps the fraction",
      expression: "a (b)/(cd) e",
      root: [...chars("a"), frac("b", "cd"), ...chars("e")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(2, den(1)),
      steps: [press("Delete", { root: chars("abcde"), selection: caret(4) })],
    },
    {
      name: "Delete in a fraction whose slots are all empty deletes it",
      expression: "a ()/() e",
      root: [...chars("a"), frac("", ""), ...chars("e")],
      start: caret(0, den(1)),
      steps: [
        press("Delete", {
          root: chars("ae"),
          selection: caret(1),
          announcement: { verbose: "fraction deleted", brief: "fraction" },
        }),
      ],
    },
    {
      name: "In delete mode, Backspace in a fraction whose slots are all empty deletes it",
      expression: "a ()/() e",
      root: [...chars("a"), frac("", ""), ...chars("e")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0, den(1)),
      steps: [press("Backspace", { root: chars("ae"), selection: caret(1) })],
    },
  ]),
  ...editingGroup("Optional slots", [
    {
      name: "Backspace in an empty superscript removes it and moves to the end of the subscript, which is read before it",
      expression: "x^()_(1)",
      root: [...chars("x"), scripts("", "1")],
      start: caret(0, sup(1)),
      steps: [
        press("Backspace", {
          root: [...chars("x"), scripts(null, "1")],
          selection: caret(1, sub(1)),
          announcement: {
            verbose: "superscript deleted",
            brief: "superscript",
            superbrief: "sup",
          },
        }),
      ],
    },
    {
      name: "Backspace in the only script, when it's empty, removes the subsup",
      expression: "x^()",
      root: [...chars("x"), scripts("", null)],
      start: caret(0, sup(1)),
      steps: [press("Backspace", { root: chars("x"), selection: caret(1) })],
    },
    {
      name: "Backspace in a subsup whose scripts are both empty deletes it",
      expression: "x^()_()",
      root: [...chars("x"), scripts("", "")],
      start: caret(0, sub(1)),
      steps: [press("Backspace", { root: chars("x"), selection: caret(1) })],
    },
    {
      name: "Backspace in an empty subscript, which is read first, removes it and moves out before the subsup",
      expression: "x^(2)_()",
      root: [...chars("x"), scripts("2", "")],
      start: caret(0, sub(1)),
      steps: [
        press("Backspace", {
          root: [...chars("x"), scripts("2", null)],
          selection: caret(1),
        }),
      ],
    },
    {
      name: "Delete in an empty superscript, which is read last, removes it and moves out after the subsup",
      expression: "x^()_(1) y",
      root: [...chars("x"), scripts("", "1"), ...chars("y")],
      start: caret(0, sup(1)),
      steps: [
        press("Delete", {
          root: [...chars("x"), scripts(null, "1"), ...chars("y")],
          selection: caret(2),
        }),
      ],
    },
    {
      name: "Delete in an empty subscript removes it and moves to the start of the superscript, which is read after it",
      expression: "x^(2)_()",
      root: [...chars("x"), scripts("2", "")],
      start: caret(0, sub(1)),
      steps: [
        press("Delete", {
          root: [...chars("x"), scripts("2", null)],
          selection: caret(0, sup(1)),
        }),
      ],
    },
    {
      name: "In delete mode, Backspace in an empty superscript removes it rather than unwrapping",
      expression: "x^()_(1)",
      root: [...chars("x"), scripts("", "1")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0, sup(1)),
      steps: [
        press("Backspace", {
          root: [...chars("x"), scripts(null, "1")],
          selection: caret(1, sub(1)),
        }),
      ],
    },
    {
      name: "Backspace in an empty radical index removes it",
      expression: "a root(())(b)",
      root: [...chars("a"), root("", "b")],
      start: caret(0, inSlot(1, "index")),
      steps: [
        press("Backspace", {
          root: [...chars("a"), root(null, "b")],
          selection: caret(1),
          announcement: { verbose: "index deleted", brief: "index" },
        }),
      ],
    },
    {
      name: "In delete mode, Delete in an empty radical index removes it and moves into the radicand",
      expression: "root(())(b)",
      root: [root("", "b")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0, inSlot(0, "index")),
      steps: [
        press("Delete", {
          root: [root(null, "b")],
          selection: caret(0, inSlot(0, "radicand")),
        }),
      ],
    },
    {
      name: "Backspace in an empty upper limit of a sum removes just that limit and moves to the end of the lower limit",
      expression: "sum_(i)^() a",
      root: [bead(sum, {}, { upper: [], lower: chars("i") }), ...chars("a")],
      start: caret(0, inSlot(0, "upper")),
      steps: [
        press("Backspace", {
          root: [bead(sum, {}, { lower: chars("i") }), ...chars("a")],
          selection: caret(1, inSlot(0, "lower")),
        }),
      ],
    },
    {
      name: "Backspace in a sum whose limits are both empty removes one limit at a time, keeping the sign",
      expression: "sum_()^() a",
      root: [bead(sum, {}, { upper: [], lower: [] }), ...chars("a")],
      start: caret(0, inSlot(0, "upper")),
      steps: [
        press("Backspace", {
          root: [bead(sum, {}, { lower: [] }), ...chars("a")],
          selection: caret(0, inSlot(0, "lower")),
        }),
        press("Backspace", {
          root: [bead(sum), ...chars("a")],
          selection: caret(0),
        }),
      ],
    },
    {
      name: "Backspace in an empty index of an empty radical deletes the radical",
      expression: "a root(())()",
      root: [...chars("a"), root("", "")],
      start: caret(0, inSlot(1, "index")),
      steps: [press("Backspace", { root: chars("a"), selection: caret(1) })],
    },
  ]),
  ...editingGroup("Slot-array items", [
    {
      name: "Backspace removes empty matrix rows down to the minimum, then the matrix",
      expression: "[ a ; ; ]",
      root: [mat(["a"], [""], [""])],
      start: caret(0, cell(0, 2, 0)),
      steps: [
        press("Backspace", {
          root: [mat(["a"], [""])],
          selection: caret(0, cell(0, 1, 0)),
          announcement: { verbose: "row deleted", brief: "row" },
        }),
        press("Backspace", {
          root: [mat(["a"])],
          selection: caret(1, cell(0, 0, 0)),
          announcement: { verbose: "row deleted", brief: "row" },
        }),
        press("Backspace", {
          root: [mat([""])],
          selection: caret(0, cell(0, 0, 0)),
          announcement: { verbose: "a deleted", brief: "a" },
        }),
        press("Backspace", {
          root: [],
          selection: caret(0),
          announcement: { verbose: "matrix deleted", brief: "matrix" },
        }),
      ],
    },
    {
      name: "Backspace in an empty matrix row moves to the end of the cell before it",
      expression: "[ a b ; ]",
      root: [mat(["a", "b"], ["", ""])],
      start: caret(0, cell(0, 1, 1)),
      steps: [
        press("Backspace", {
          root: [mat(["a", "b"])],
          selection: caret(1, cell(0, 0, 1)),
        }),
      ],
    },
    {
      name: "Delete in an empty first matrix row moves to the start of the next row",
      expression: "[ ; c d ]",
      root: [mat(["", ""], ["c", "d"])],
      start: caret(0, cell(0, 0, 1)),
      steps: [
        press("Delete", {
          root: [mat(["c", "d"])],
          selection: caret(0, cell(0, 0, 0)),
        }),
      ],
    },
    {
      name: "Backspace in an empty matrix column removes it",
      expression: "[ a , ; c , ]",
      root: [mat(["a", ""], ["c", ""])],
      start: caret(0, cell(0, 0, 1)),
      steps: [
        press("Backspace", {
          root: [mat(["a"], ["c"])],
          selection: caret(1, cell(0, 0, 0)),
          announcement: { verbose: "column deleted", brief: "column" },
        }),
      ],
    },
    {
      name: "In move mode, Backspace in an empty cell of a non-empty row and column moves to the cell before it",
      expression: "[ a , ; c d ]",
      root: [mat(["a", ""], ["c", "d"])],
      preferences: { backspaceAndDelete: "move" },
      start: caret(0, cell(0, 0, 1)),
      steps: [press("Backspace", { selection: caret(1, cell(0, 0, 0)) })],
    },
    {
      name: "In delete mode, Backspace in an empty matrix row removes it rather than unwrapping",
      expression: "[ a ; ]",
      root: [mat(["a"], [""])],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0, cell(0, 1, 0)),
      steps: [
        press("Backspace", {
          root: [mat(["a"])],
          selection: caret(1, cell(0, 0, 0)),
        }),
      ],
    },
    {
      name: "Backspace in an empty piecewise case removes it",
      expression: "{ x , a ; , }",
      root: [cases(["x", "a"], ["", ""])],
      start: caret(0, inItem(0, "cases", 1, "value")),
      steps: [
        press("Backspace", {
          root: [cases(["x", "a"])],
          selection: caret(1, inItem(0, "cases", 0, "condition")),
          announcement: { verbose: "case deleted", brief: "case" },
        }),
      ],
    },
    {
      name: "Delete in an empty last equation of a system removes it and moves out after the system",
      expression: "{ a ; }",
      root: [equations("a", "")],
      start: caret(0, inItem(0, "equations", 1, "equation")),
      steps: [
        press("Delete", {
          root: [equations("a")],
          selection: caret(1),
          announcement: { verbose: "row deleted", brief: "row" },
        }),
      ],
    },
    {
      name: "Backspace in a system's only equation, when it's empty, deletes the system",
      expression: "a { }",
      root: [...chars("a"), equations("")],
      start: caret(0, inItem(1, "equations", 0, "equation")),
      steps: [press("Backspace", { root: chars("a"), selection: caret(1) })],
    },
    {
      name: "In delete mode, Delete in an empty equation of a system removes it",
      expression: "{ ; b }",
      root: [equations("", "b")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0, inItem(0, "equations", 0, "equation")),
      steps: [
        press("Delete", {
          root: [equations("b")],
          selection: caret(0, inItem(0, "equations", 0, "equation")),
        }),
      ],
    },
    {
      name: "Backspace in an empty optional condition removes it before the case",
      expression: "{ x , ; y , }",
      root: [
        bead(
          piecewiseOptionalCond,
          { separator: "," },
          {
            cases: [
              { value: chars("x"), condition: [] },
              { value: chars("y"), condition: [] },
            ],
          },
        ),
      ],
      start: caret(0, inItem(0, "cases", 1, "condition")),
      steps: [
        press("Backspace", {
          root: [
            bead(
              piecewiseOptionalCond,
              { separator: "," },
              {
                cases: [
                  { value: chars("x"), condition: [] },
                  { value: chars("y"), condition: null },
                ],
              },
            ),
          ],
          selection: caret(1, inItem(0, "cases", 1, "value")),
          announcement: {
            verbose: "condition deleted",
            brief: "condition",
            superbrief: "cond",
          },
        }),
      ],
    },
  ]),
  ...editingGroup("Unwrapping", [
    {
      name: "In delete mode, Backspace at the start of a matrix cell spills every cell in reading order",
      expression: "x [ a b ; c d ]",
      root: [...chars("x"), mat(["a", "b"], ["c", "d"])],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0, cell(1, 1, 0)),
      steps: [
        press("Backspace", { root: chars("xabcd"), selection: caret(3) }),
      ],
    },
    {
      name: "In delete mode, unwrapping keeps beads nested in the slots",
      expression: "((a)/(b))/(c) d",
      root: [
        bead(
          fraction,
          {},
          { numerator: [frac("a", "b")], denominator: chars("c") },
        ),
        ...chars("d"),
      ],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0, den(0)),
      steps: [
        press("Backspace", {
          root: [frac("a", "b"), ...chars("cd")],
          selection: caret(1),
        }),
      ],
    },
    {
      name: "In delete mode, Backspace at the start of a superscript unwraps the subsup, keeping the subscript first as it's read",
      expression: "x^(2)_(1)",
      root: [...chars("x"), scripts("2", "1")],
      preferences: { backspaceAndDelete: "delete" },
      start: caret(0, sup(1)),
      steps: [press("Backspace", { root: chars("x12"), selection: caret(2) })],
    },
  ]),
]);
