import { describe, expect, test } from "vitest";
import {
  add,
  constants,
  divide,
  integral as integralOf,
  multiply,
  power,
  symbol,
  toDebugString,
  type Node,
} from "@bamboo-math/structs";
import {
  bead,
  fraction,
  integral,
  parseStructs,
  subsup,
  type Strand,
} from "../../index.js";
import { chars } from "../../chars.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Integral beads, with the integrand and differential after them, through
// `parseStructs` and the default grammar. The rules are in strands'
// glossary, under "Differential".

const sign = bead(integral);
const over = (numerator: string, denominator: string) =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );
const squared = bead(subsup, {}, { sup: chars("2"), sub: null });
const parse = (strand: Strand) =>
  parseStructs(strand, defaultGrammarParselets, {});

describe("integrals", () => {
  test.each<[string, Strand, string]>([
    // The integrand runs to the differential, across + and −.
    ["∫ x dx", [sign, ...chars("xdx")], "∫ x dx"],
    [
      "∫ x² + 1 dx + 3",
      [sign, ...chars("x"), squared, ...chars("+1dx+3")],
      "∫ (x^2 + 1) dx + 3",
    ],
    ["∫ dx", [sign, ...chars("dx")], "∫ 1 dx"],
    // A function's argument ends before the differential.
    ["∫ sin x dx", [sign, ...chars("sinxdx")], "∫ sin x dx"],
    // Of the differentials in one product, the rightmost wins.
    ["∫ d dt", [sign, ...chars("ddt")], "∫ d dt"],
    // What comes after the differential is outside the integral.
    ["∫ x dx y", [sign, ...chars("xdxy")], "∫ x dx · y"],
    ["∫ x dx + y dy", [sign, ...chars("xdx+ydy")], "∫ x dx + ydy"],
    ["2∫ x dx = 4", [...chars("2"), sign, ...chars("xdx=4")], "2 · ∫ x dx = 4"],
    // Integrals nest from the inside out, and one after a differential is
    // a new integral.
    ["∫∫ xy dx dy", [sign, sign, ...chars("xydxdy")], "∫ ∫ (xy) dx dy"],
    // A differential in a fraction's numerator, which ends the integral.
    ["∫ dx/x", [sign, over("dx", "x")], "∫ (1 / x) dx"],
    [
      "∫ 2·x dx/(x+1) + 1",
      [sign, ...chars("2"), over("xdx", "x+1"), ...chars("+1")],
      "∫ (2(x / (x + 1))) dx + 1",
    ],
    // A differential written first takes the product after it.
    [
      "∫ dx e^x + 1",
      [
        sign,
        ...chars("dxe"),
        bead(subsup, {}, { sup: chars("x"), sub: null }),
        ...chars("+1"),
      ],
      "∫ e^x dx + 1",
    ],
    [
      "∫ dx ∫ dy y",
      [sign, ...chars("dx"), sign, ...chars("dyy")],
      "∫ 1 dx · ∫ y dy",
    ],
    [
      "∫ dx (x ∫ y dy)",
      [sign, ...chars("dx(x"), sign, ...chars("ydy)")],
      "∫ (x · ∫ y dy) dx",
    ],
  ])("%s", (_, strand, expected) => {
    const { result, issues } = parse(strand);
    expect(issues).toEqual([]);
    expect(toDebugString(result!)).toBe(expected);
  });

  // The variable is a symbol in the integrand, whatever its letter is outside.
  const [i, e] = [symbol("i"), symbol("e")];
  test.each<[string, Strand, Node]>([
    ["∫ i di", [sign, ...chars("idi")], integralOf(i, i)],
    [
      "only the variable: ∫ ex de + e",
      [sign, ...chars("exde+e")],
      add(integralOf(multiply.implicit(e, symbol("x")), e), constants.e),
    ],
    ["written first: ∫ di i", [sign, ...chars("dii")], integralOf(i, i)],
    [
      "in a fraction with the differential: ∫ i di/i",
      [sign, ...chars("i"), over("di", "i")],
      integralOf(multiply.implicit(i, divide(1, i)), i),
    ],
    [
      "not in the bounds: ∫_0^e e de",
      [
        bead(integral, {}, { lower: chars("0"), upper: chars("e") }),
        ...chars("ede"),
      ],
      integralOf(e, e, 0, constants.e),
    ],
  ])("reads the variable as a symbol, %s", (_name, strand, expected) => {
    const { result, issues } = parse(strand);
    expect(issues).toEqual([]);
    expect(result).toEqual(expected);
  });

  test("bounds below and above the sign make it definite", () => {
    const strand = [
      bead(integral, {}, { lower: chars("0"), upper: chars("1") }),
      ...chars("x"),
      squared,
      ...chars("dx"),
    ];
    expect(parse(strand).result).toEqual(integralOf(power("x", 2), "x", 0, 1));
  });

  test("a definite integral binds its variable in its integrand", () => {
    const strand = [
      bead(integral, {}, { lower: chars("0"), upper: chars("1") }),
      ...chars("tdt"),
    ];
    const { nodes } = parse(strand);
    const located = nodes().filter(
      (n) => n.node.kind === "symbol" && n.node.name === "t",
    );
    expect(located.map((n) => n.boundBy()?.binder.node.kind)).toEqual([
      "integral",
      "integral",
    ]);
    expect(located[0]!.node).toEqual(symbol("t"));
  });

  test.each<[string, Strand, string]>([
    [
      "no differential, while it's typed",
      [sign, ...chars("x")],
      "missingDifferential",
    ],
    [
      "a derivative, not a differential",
      [sign, over("dy", "dx")],
      "missingDifferential",
    ],
    [
      "one bound only",
      [bead(integral, {}, { lower: chars("0"), upper: null }), ...chars("xdx")],
      "unsupported",
    ],
    [
      "differentials first for two signs",
      [sign, sign, ...chars("dxdyf")],
      "unsupported",
    ],
  ])("%s is an issue", (_, strand, kind) => {
    const { result, issues } = parse(strand);
    expect(result).toBeUndefined();
    expect(issues.map((issue) => issue.kind)).toContain(kind);
  });
});
