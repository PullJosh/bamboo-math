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
  serializeLatex,
  subsup,
  sum,
  system,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import { parseLatex } from "./index.js";

// Beads written as LaTeX by the bead types' serializers read back into the
// same beads (root ADR 0003), so copying from one input and pasting into
// another through LaTeX loses nothing these bead types hold.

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

describe("LaTeX written from beads reads back as them", () => {
  test.each<[string, Strand]>([
    ["chars", strand("x+1=y")],
    ["the input's operators", strand("2×3−4⋅5÷6±7")],
    ["relations", strand("a≤b≥c≠d≈e")],
    ["Greek letters", strand("αθπΣΩ")],
    ["a command before a letter", strand("πr")],
    ["LaTeX syntax", strand("{50%}")],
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
      "a piecewise function with spaces",
      strand(cases("space", [["1", "x>0"]])),
    ],
    [
      "a piecewise function with an otherwise, separated by if",
      strand(cases("if", [["1", "x>0"]], "0")),
    ],
    [
      "a piecewise function with an otherwise, separated by ,",
      strand(cases(",", [["1", "x>0"]], "0")),
    ],
    [
      "a piecewise function with an otherwise, separated by space",
      strand(cases("space", [["1", "x>0"]], "0")),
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
    const latex = serializeLatex(beads, beadTypes);
    const { result } = parseLatex(latex);
    expect(result).toEqual(beads);
  });

  // The writer and the reader each keep a table of commands, so a character
  // the writer gives a command the reader lacks would not paste back. This
  // writes each character in ASCII, Greek and the math blocks and reads back
  // every one written as a command.
  test("every character written as a command reads back as itself", () => {
    const blocks = [
      [0x21, 0x7e],
      [0x370, 0x3ff],
      [0x2000, 0x22ff],
    ] as const;
    const unread: string[] = [];
    for (const [first, last] of blocks) {
      for (let code = first; code <= last; code++) {
        const beads = chars(String.fromCodePoint(code));
        const latex = serializeLatex(beads, beadTypes);
        if (!latex.startsWith("\\")) continue;
        const { result } = parseLatex(latex);
        if (JSON.stringify(result) !== JSON.stringify(beads)) {
          unread.push(latex);
        }
      }
    }
    expect(unread).toEqual([]);
  });

  test("function names, written as commands, read back as their letters", () => {
    const beads = strand("sinx+lcm(a,b)");
    const latex = serializeLatex(beads, beadTypes, {
      names: { functions: ["sin", "lcm"] },
    });
    expect(latex).toBe("\\sin x+\\operatorname{lcm}(a,b)");
    const { result } = parseLatex(latex);
    expect(result).toEqual(beads);
  });
});
