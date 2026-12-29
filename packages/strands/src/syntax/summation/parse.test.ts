import { describe, expect, test } from "vitest";
import {
  add,
  call,
  constants,
  defaultFunctions,
  grouped,
  integer,
  multiply,
  power,
  product,
  summation,
  symbol,
  toDebugString,
  type Context,
  type Node,
} from "@bamboo-math/structs";
import {
  bead,
  integral,
  parseStructs,
  product as productBead,
  subsup,
  sum,
  type Strand,
} from "../../index.js";
import { chars } from "../../chars.js";
import { defaultGrammarParselets } from "../../fixtures/default-grammar-parselets.js";

// Sum beads, with the product after them, through `parseStructs` and the
// default grammar.

const sigma = (lower: string, upper: string) =>
  bead(sum, {}, { lower: chars(lower), upper: chars(upper) });
const squared = bead(subsup, {}, { sup: chars("2"), sub: null });
const parse = (strand: Strand, context: Context = {}) =>
  parseStructs(strand, defaultGrammarParselets, context);
/** `∑_{n=1}^5`. */
const overN = sigma("n=1", "5");

describe("sums", () => {
  test.each<[string, Strand, string]>([
    ["∑ n²", [overN, ...chars("n"), squared], "∑_{n = 1}^5 n^2"],
    // The summand ends before a + or −.
    [
      "∑ n² + n",
      [overN, ...chars("n"), squared, ...chars("+n")],
      "∑_{n = 1}^5 n^2 + n",
    ],
    ["∑ n − 1", [overN, ...chars("n−1")], "∑_{n = 1}^5 n - 1"],
    [
      "∑ (n² + n)",
      [overN, ...chars("(n"), squared, ...chars("+n)")],
      "∑_{n = 1}^5 (n^2 + n)",
    ],
    // It takes the whole product after it, written either way.
    ["∑ 2n", [overN, ...chars("2n")], "∑_{n = 1}^5 (2n)"],
    ["∑ 2×n", [overN, ...chars("2×n")], "∑_{n = 1}^5 (2 × n)"],
    ["∑ −n", [overN, ...chars("−n")], "∑_{n = 1}^5 -n"],
    [
      "2∑ n = m",
      [...chars("2"), overN, ...chars("n=m")],
      "2 · ∑_{n = 1}^5 n = m",
    ],
    [
      "∑∑ mn",
      [overN, sigma("m=1", "n"), ...chars("mn")],
      "∑_{n = 1}^5 ∑_{m = 1}^n (mn)",
    ],
    [
      "∫ ∑ nx dx",
      [bead(integral), overN, ...chars("nxdx")],
      "∫ ∑_{n = 1}^5 (nx) dx",
    ],
    ["to ∞", [sigma("n=a+1", "∞"), ...chars("n")], "∑_{n = (a + 1)}^∞ n"],
  ])("%s", (_name, strand, expected) => {
    const { result, issues } = parse(strand);
    expect(issues).toEqual([]);
    expect(result && toDebugString(result)).toBe(expected);
  });

  test.each<[string, Strand, string]>([
    [
      "no limits",
      [bead(sum, {}, { lower: null, upper: null }), ...chars("n")],
      "unsupported",
    ],
    [
      "no last value",
      [bead(sum, {}, { lower: chars("n=1"), upper: null }), ...chars("n")],
      "unsupported",
    ],
    ["an index alone", [sigma("n", "5"), ...chars("n")], "unsupported"],
    ["an inequality", [sigma("n>1", "5"), ...chars("n")], "unsupported"],
    ["a chain", [sigma("n=m=1", "5"), ...chars("n")], "unsupported"],
    [
      "a number as its index",
      [sigma("2=1", "5"), ...chars("n")],
      "unsupported",
    ],
    ["the constant π", [sigma("π=1", "5"), ...chars("n")], "unsupported"],
    ["an empty upper limit", [sigma("n=1", ""), ...chars("n")], "empty"],
    ["no summand", [overN], "missingOperand"],
  ])("with %s, isn't read", (_name, strand, kind) => {
    const { result, issues } = parse(strand);
    expect(result).toBeUndefined();
    expect(issues.map((issue) => issue.kind)).toEqual([kind]);
  });

  const i = symbol("i");
  const e = symbol("e");
  const f = symbol("f");
  const one = integer(1);
  const n = symbol("n");
  /** `f` as a function, called only with parentheses. */
  const context = {
    functions: [...defaultFunctions, { name: "f", parenthesesRequired: true }],
  };

  // The index is a symbol, whatever its letter is outside the sum.
  test.each<[string, Strand, Node]>([
    [
      "∑ i²",
      [sigma("i=1", "n"), ...chars("i"), squared],
      summation(power(i, 2), i, one, n),
    ],
    ["∑ e", [sigma("e=1", "n"), ...chars("e")], summation(e, e, one, n)],
    [
      "only the index: ∑ ie",
      [sigma("i=1", "n"), ...chars("ie")],
      summation(multiply.implicit(i, constants.e), i, one, n),
    ],
    [
      "only inside the sum: ∑ i + i",
      [sigma("i=1", "n"), ...chars("i+i")],
      add(summation(i, i, one, n), constants.i),
    ],
    [
      "not in the last value, which is outside it",
      [sigma("i=1", "i"), ...chars("i")],
      summation(i, i, one, constants.i),
    ],
    [
      "in a subscript: ∑ x_i",
      [
        sigma("i=1", "n"),
        ...chars("x"),
        bead(subsup, {}, { sub: chars("i"), sup: null }),
      ],
      summation(symbol("x", i), i, one, n),
    ],
    [
      "in the limits and summand of a sum inside: ∑∑ ij",
      [sigma("i=1", "n"), sigma("j=i", "n"), ...chars("ij")],
      summation(
        summation(multiply.implicit(i, symbol("j")), symbol("j"), i, n),
        i,
        one,
        n,
      ),
    ],
    [
      "a function's name as the index: ∑ f(n)",
      [sigma("f=1", "n"), ...chars("f(n)")],
      summation(multiply.implicit(f, grouped(n)), f, one, n),
    ],
    [
      "a function's name with the index in it: ∑ sin n",
      [overN, ...chars("sinn")],
      summation(call.bare(constants.sin, n), n, one, integer(5)),
    ],
  ])("reads the index as a symbol, %s", (_name, strand, expected) => {
    const { result, issues } = parse(strand, context);
    expect(issues).toEqual([]);
    expect(result).toEqual(expected);
  });

  // A product bead is read just as a sum bead is.
  const pi = bead(productBead, {}, { lower: chars("i=1"), upper: chars("n") });
  test.each<[string, Strand, Node]>([
    ["∏ i²", [pi, ...chars("i"), squared], product(power(i, 2), i, one, n)],
    ["∏ i + n", [pi, ...chars("i+n")], add(product(i, i, one, n), n)],
    [
      "∏ ∑ n",
      [pi, overN, ...chars("n")],
      product(summation(n, n, one, integer(5)), i, one, n),
    ],
  ])("reads a product over an index, %s", (_name, strand, expected) => {
    const { result, issues } = parse(strand, context);
    expect(issues).toEqual([]);
    expect(result).toEqual(expected);
  });

  test("binds its index below the sign and in the summand, not after it", () => {
    const { nodes } = parse([overN, ...chars("n"), squared, ...chars("+n")]);
    expect(
      nodes("symbol").map((located) => [
        located.range.start.path.length,
        located.boundBy()?.binder.node.kind,
      ]),
    ).toEqual([
      [1, "summation"],
      [0, "summation"],
      [0, undefined],
    ]);
  });
});
