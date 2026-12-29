import { describe, expect, test } from "vitest";
import {
  bead,
  char,
  chars,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  product,
  radical,
  serializePlainText,
  subsup,
  sum,
  system,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import { parsePlainText } from "./index.js";

// Beads written as plain text by the bead types' serializers read back into
// the same beads. Plain text is lossier than LaTeX (root ADR 0003), so what
// comes back changed is listed at the end.

const beadTypes = [
  char,
  fraction,
  subsup,
  radical,
  matrix,
  sum,
  product,
  integral,
  limit,
  piecewise,
  system,
];

const strand = (...parts: (string | Bead)[]): Strand =>
  parts.flatMap((part) => (typeof part === "string" ? chars(part) : [part]));

const half = bead(
  fraction,
  {},
  { numerator: chars("1"), denominator: chars("2") },
);

const cases = (
  separator: "," | ";" | "space" | "if",
  rows: [string, string][],
  otherwise?: string,
) =>
  bead(
    piecewise,
    { separator },
    {
      cases: rows.map(([value, condition]) => ({
        value: chars(value),
        condition: chars(condition),
      })),
      ...(otherwise !== undefined && { otherwise: chars(otherwise) }),
    },
  );

describe("plain text written from beads reads back as them", () => {
  test.each<[string, Strand]>([
    ["chars", strand("x+1=y")],
    ["the input's operators", strand("2−4⋅5±7")],
    ["a sign after an operator", strand("x+−2")],
    ["relations", strand("a≤b≥c≠d≈e")],
    ["Greek letters", strand("α+θ+π+Σ+Ω")],
    ["a name before a letter", strand("πr")],
    ["a mixed number", strand("2", half, "x")],
    ["an interval and a call", strand("f(x)∈[0,1)")],
    ["bars", strand("|x|+|y|")],
    ["an arrow and infinity", strand("x→∞")],
    ["set operators", strand("k∈A∪B∩C∖D")],
    ["a lambda's arrow", strand("x↦x+1")],
    ["a partial derivative's ∂", strand("∂x∂y")],
    [
      "a fraction",
      strand(
        bead(
          fraction,
          {},
          { numerator: chars("x+1"), denominator: chars("2") },
        ),
        "x",
      ),
    ],
    ["an empty slot", strand(bead(fraction, {}, { numerator: chars("x") }))],
    [
      "scripts",
      strand("x", bead(subsup, {}, { sub: chars("1"), sup: chars("2") })),
    ],
    ["a superscript", strand("e", bead(subsup, {}, { sup: chars("−x") }))],
    ["a square root", strand(bead(radical, {}, { radicand: chars("x+1") }))],
    [
      "a root with an index",
      strand(bead(radical, {}, { index: chars("3"), radicand: chars("x") })),
    ],
    [
      "a matrix",
      strand(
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
      ),
    ],
    [
      "a sum",
      strand(bead(sum, {}, { lower: chars("i=1"), upper: chars("n") }), "i"),
    ],
    [
      "a product",
      strand(
        bead(product, {}, { lower: chars("i=1"), upper: chars("n") }),
        "i",
      ),
    ],
    [
      "an integral",
      strand(
        bead(integral, {}, { lower: chars("0"), upper: chars("1") }),
        "xdx",
      ),
    ],
    ["a limit", strand(bead(limit, {}, { lower: chars("x→0") }), "x")],
    [
      "a piecewise function with if",
      strand(
        cases("if", [
          ["x", "x≥0"],
          ["−x", "x<0"],
        ]),
      ),
    ],
    ["a piecewise function with commas", strand(cases(",", [["1", "x>0"]]))],
    [
      "a piecewise function with an otherwise, separated by if",
      strand(cases("if", [["1", "x>0"]], "0")),
    ],
    [
      "a piecewise function with an otherwise, separated by ,",
      strand(cases(",", [["1", "x>0"]], "0")),
    ],
    [
      "a system",
      strand(
        bead(
          system,
          {},
          {
            equations: [
              { equation: chars("x+y=1") },
              { equation: chars("x−y=3") },
            ],
          },
        ),
      ),
    ],
  ])("%s", (_, beads) => {
    const text = serializePlainText(beads, beadTypes);
    const { result } = parsePlainText(text);
    expect(result).toEqual(beads);
  });
});

describe("plain text that reads back changed", () => {
  test.each<[string, Strand, Strand]>([
    ["every sign for times is ⋅", strand("2×3"), strand("2⋅3")],
    ["÷ is a fraction", strand("1÷2"), strand(half)],
    [
      "a fraction after a letter keeps its parentheses, as a call's does",
      strand("x", half),
      strand("x(", half, ")"),
    ],
  ])("%s", (_, beads, expected) => {
    const { result } = parsePlainText(serializePlainText(beads, beadTypes));
    expect(result).toEqual(expected);
  });
});
