import { bead } from "../../bead-type.js";
import { fraction, matrix, subsup } from "../../bead-types.js";
import type { Strand } from "../../strand.js";
import { chars } from "../bead-types.js";
import { at, caret, inCell, inSlot, select } from "../scenarios.js";
import { editingGroup, press } from "./scenario.js";

/** A step into the entry of one cell of a matrix at the start of the root. */
const cell = (row: number, col: number) =>
  inCell(0, "cells", row, col, "entry");

/** A fraction with the given numerator and denominator. */
function frac(numerator: Strand, denominator: Strand = []) {
  return bead(fraction, {}, { numerator, denominator });
}

export const fractionScenarios = editingGroup("Fractions", [
  {
    name: "Slash after a term makes it the numerator",
    screenReader: true,
    expression: "2x",
    root: chars("2x"),
    start: caret(2),
    steps: [
      press("/", {
        root: [frac(chars("2x"))],
        selection: caret(0, inSlot(0, "denominator")),
        announcement: {
          verbose: "fraction, denominator, blank",
          superbrief: "fraction, den, blank",
        },
      }),
    ],
  },
  {
    name: "Slash takes only the term after the last operator",
    expression: "a+3y",
    root: chars("a+3y"),
    start: caret(4),
    steps: [
      press("/", {
        root: [...chars("a+"), frac(chars("3y"))],
        selection: caret(0, inSlot(2, "denominator")),
      }),
    ],
  },
  {
    name: "Slash after a parenthesized group takes the whole group",
    expression: "2=(a+b)",
    root: chars("2=(a+b)"),
    start: caret(7),
    steps: [
      press("/", {
        root: [...chars("2="), frac(chars("(a+b)"))],
        selection: caret(0, inSlot(2, "denominator")),
      }),
    ],
  },
  {
    name: "Slash inside an open parenthesis stops at it",
    expression: "(ab",
    root: chars("(ab"),
    start: caret(3),
    steps: [
      press("/", {
        root: [...chars("("), frac(chars("ab"))],
        selection: caret(0, inSlot(1, "denominator")),
      }),
    ],
  },
  {
    name: "Slash after an exponent takes the bead with its base",
    expression: "1+x²",
    root: [...chars("1+x"), bead(subsup, {}, { sup: chars("2") })],
    start: caret(4),
    steps: [
      press("/", {
        root: [
          ...chars("1+"),
          frac([...chars("x"), bead(subsup, {}, { sup: chars("2") })]),
        ],
        selection: caret(0, inSlot(2, "denominator")),
      }),
    ],
  },
  {
    name: "Slash at the start of a strand makes an empty fraction",
    expression: "x",
    root: chars("x"),
    start: caret(0),
    steps: [
      press("/", {
        root: [frac([]), ...chars("x")],
        selection: caret(0, inSlot(0, "numerator")),
        announcement: {
          verbose: "fraction, numerator, blank",
          superbrief: "fraction, num, blank",
        },
      }),
    ],
  },
  {
    name: "Slash right after an operator makes an empty fraction",
    expression: "a+",
    root: chars("a+"),
    start: caret(2),
    steps: [
      press("/", {
        root: [...chars("a+"), frac([])],
        selection: caret(0, inSlot(2, "numerator")),
      }),
    ],
  },
  {
    name: "Slash with a selection makes the selection the numerator",
    expression: "a+bc",
    root: chars("a+bc"),
    start: select(at(3), at(0)),
    steps: [
      press("/", {
        root: [frac(chars("a+b")), ...chars("c")],
        selection: caret(0, inSlot(0, "denominator")),
      }),
    ],
  },
  {
    name: "Slash with a slot range clears the slots and makes a fraction in the first",
    expression: "[[a, b], [c, d]]",
    root: [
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
    ],
    start: select(at(0, cell(0, 0)), at(1, cell(0, 1))),
    steps: [
      press("/", {
        root: [
          bead(
            matrix,
            {},
            {
              cells: [
                [{ entry: [frac([])] }, { entry: [] }],
                [{ entry: chars("c") }, { entry: chars("d") }],
              ],
            },
          ),
        ],
        selection: caret(0, cell(0, 0), inSlot(0, "numerator")),
      }),
    ],
  },
]);
