import {
  bead,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  system,
  type Strand,
} from "@math-libraries/strands";
import {
  accent,
  chars,
  longDivision,
  piecewiseOptionalCond,
  prescript,
  tuple,
} from "./bead-types.js";

/**
 * AI-GENERATED DESCRIPTION: A named set of contents for trying out an input,
 * as listed in {@link examples}.
 */
export interface Example {
  /**
   * AI-GENERATED DESCRIPTION: What the contents are, such as "Quadratic
   * formula".
   */
  name: string;
  /** AI-GENERATED DESCRIPTION: The contents, as a root strand. */
  root: Strand;
}

const sq = () => bead(subsup, {}, { sup: chars("2") });

/**
 * AI-GENERATED DESCRIPTION: Sample contents for demos and the playground,
 * such as the quadratic formula, a matrix and a system of equations, ending
 * with an empty input. Some use the fixtures' custom bead types, such as
 * {@link accent} and {@link tuple}, so an input that shows them needs a
 * plugin with those bead types.
 */
export const examples: Example[] = [
  {
    name: "Quadratic formula",
    root: [
      ...chars("x="),
      bead(
        fraction,
        {},
        {
          numerator: [
            ...chars("-b±"),
            bead(
              radical,
              {},
              { radicand: [...chars("b"), sq(), ...chars("-4ac")] },
            ),
          ],
          denominator: chars("2a"),
        },
      ),
    ],
  },
  {
    name: "Sum",
    root: [
      bead(sum, {}, { upper: chars("n"), lower: chars("i=1") }),
      ...chars("i"),
      sq(),
      ...chars("="),
      bead(
        fraction,
        {},
        { numerator: chars("n(n+1)(2n+1)"), denominator: chars("6") },
      ),
    ],
  },
  {
    name: "Integral",
    root: [
      bead(integral, {}, { upper: chars("1"), lower: chars("0") }),
      ...chars("x"),
      sq(),
      ...chars("dx="),
      bead(fraction, {}, { numerator: chars("1"), denominator: chars("3") }),
    ],
  },
  {
    name: "Limit",
    root: [
      bead(limit, {}, { lower: chars("x→0") }),
      bead(fraction, {}, { numerator: chars("sinx"), denominator: chars("x") }),
      ...chars("=1"),
    ],
  },
  {
    name: "Matrix",
    root: [
      ...chars("A="),
      bead(
        matrix,
        {},
        {
          cells: [
            [
              { entry: chars("1") },
              { entry: chars("0") },
              { entry: chars("-2") },
            ],
            [
              { entry: chars("x") },
              {
                entry: [
                  bead(
                    fraction,
                    {},
                    { numerator: chars("1"), denominator: chars("2") },
                  ),
                ],
              },
              { entry: [] },
            ],
          ],
        },
      ),
    ],
  },
  {
    name: "Piecewise",
    root: [
      ...chars("|x|="),
      bead(
        piecewise,
        { separator: "if" },
        {
          cases: [
            { value: chars("x"), condition: chars("x≥0") },
            { value: chars("-x"), condition: chars("x<0") },
          ],
        },
      ),
    ],
  },
  {
    name: "Piecewise with an optional condition",
    root: [
      ...chars("f(x)="),
      bead(
        piecewiseOptionalCond,
        { separator: "," },
        {
          cases: [
            { value: chars("1"), condition: chars("x∈ℚ") },
            { value: chars("0") },
          ],
        },
      ),
    ],
  },
  {
    name: "System of equations",
    root: [
      bead(
        system,
        {},
        {
          equations: [
            { equation: chars("2x+y=5") },
            { equation: chars("x-y=1") },
          ],
        },
      ),
    ],
  },
  {
    name: "Accents",
    root: [
      bead(accent, { style: "hat" }, { base: chars("x") }),
      ...chars("+"),
      bead(accent, { style: "tilde" }, { base: chars("y") }),
      ...chars("="),
      bead(accent, { style: "bar" }, { base: chars("z") }),
    ],
  },
  {
    name: "Subscripts and superscripts",
    root: [
      ...chars("x"),
      bead(subsup, {}, { sup: chars("2") }),
      ...chars("+y"),
      bead(subsup, {}, { sub: chars("1") }),
      ...chars("+z"),
      bead(subsup, {}, { sup: chars("2"), sub: chars("i") }),
      ...chars("+w"),
      bead(subsup, {}),
    ],
  },
  {
    name: "Prescripts",
    root: [
      bead(
        prescript,
        {},
        { presup: chars("14"), presub: chars("6"), base: chars("C") },
      ),
      ...chars("→"),
      bead(
        prescript,
        {},
        { presup: chars("14"), presub: chars("7"), base: chars("N") },
      ),
    ],
  },
  {
    name: "Tuple",
    root: [
      ...chars("v="),
      bead(
        tuple,
        {},
        {
          entries: [
            { entry: chars("1") },
            { entry: [bead(radical, {}, { radicand: chars("2") })] },
            { entry: chars("-3") },
          ],
        },
      ),
    ],
  },
  {
    name: "Long division",
    root: [
      bead(
        longDivision,
        {},
        {
          quotient: chars("42"),
          divisor: chars("3"),
          dividend: chars("126"),
        },
      ),
    ],
  },
  {
    name: "Nested",
    root: [
      ...chars("e"),
      bead(
        subsup,
        {},
        {
          sup: [
            ...chars("-"),
            bead(
              fraction,
              {},
              {
                numerator: [...chars("x"), sq()],
                denominator: [
                  bead(
                    radical,
                    {},
                    { index: chars("3"), radicand: chars("2π") },
                  ),
                ],
              },
            ),
          ],
        },
      ),
    ],
  },
  { name: "Empty input", root: [] },
];
