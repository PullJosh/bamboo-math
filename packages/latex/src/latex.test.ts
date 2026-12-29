import { describe, expect, test } from "vitest";
import {
  bead,
  chars,
  defaultGrammar,
  fraction,
  parseStructs,
  resolveGrammar,
  type Strand,
} from "@bamboo-math/strands";
import {
  abs,
  add,
  call,
  constants,
  divide,
  eq,
  finiteSet,
  fraction as rationalFraction,
  grouped,
  integer,
  matrix as matrixNode,
  mixed,
  multiply,
  power,
  root,
  sqrt,
  negate,
  symbol,
  type Node,
} from "@bamboo-math/structs";

import { defaultLatex, latex } from "./index.js";

describe("reading LaTeX", () => {
  test("returns the strand the LaTeX writes", () => {
    expect(latex().read("\\frac{1}{2}x")).toEqual({
      result: [
        bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
        ...chars("x"),
      ],
      issues: [],
      fragments: [],
      sourceMap: [
        expect.objectContaining({ range: { path: [], start: 0, end: 12 } }),
      ],
    });
  });

  test("an issue's range counts characters of the text", () => {
    const text = "x  +  \\text{hi}";
    const { issues } = latex().read(text);
    expect(issues).toEqual([
      { kind: "unsupported", range: { path: [], start: 6, end: 11 } },
    ]);
    expect(text.slice(6, 11)).toBe("\\text");
  });

  test("a range leaves out the whitespace and comments around it", () => {
    const { issues } = latex().read("\\sqrt  % a comment");
    expect(issues).toEqual([
      { kind: "missingOperand", range: { path: [], start: 0, end: 5 } },
    ]);
  });

  test("an empty text's issue is at 0", () => {
    expect(latex().read("").issues).toEqual([
      { kind: "empty", range: { path: [], start: 0, end: 0 } },
    ]);
  });

  test("fragments' ranges count characters of the text", () => {
    const { result, fragments } = latex().read("\\alpha }");
    expect(result).toBeUndefined();
    expect(fragments).toEqual([
      { result: chars("α"), range: { path: [], start: 0, end: 6 } },
    ]);
  });

  test("the source map's ranges count characters of the text", () => {
    const text = " \\sqrt { x } ";
    const { sourceMap } = latex().read(text);
    const ranges = (entries: typeof sourceMap): unknown[] =>
      entries.map((entry) => ({
        range: entry.range,
        ...(entry.inner && { inner: entry.inner }),
        parts: ranges(entry.parts),
      }));
    expect(ranges(sourceMap)).toEqual([
      {
        range: { path: [], start: 1, end: 12 },
        parts: [
          {
            range: { path: [], start: 9, end: 10 },
            parts: [],
          },
        ],
      },
    ]);
  });

  test.each([
    ["letters", "x".repeat(6_000)],
    ["a sum", "x+".repeat(3_000) + "x"],
  ])("reads long LaTeX: %s", (_, text) => {
    const { result, issues, sourceMap } = latex().read(text);
    expect(issues).toEqual([]);
    expect(result).toHaveLength(text.length);
    expect(sourceMap[0]!.range).toEqual({
      path: [],
      start: 0,
      end: text.length,
    });
  });
});

describe("leaving a piece out", () => {
  const format = latex([defaultLatex({ fractions: false, matrices: false })]);

  test.each([
    ["\\frac{1}{2}", { path: [], start: 0, end: 5 }],
    ["\\begin{matrix}1\\end{matrix}", { path: [], start: 0, end: 14 }],
  ])("makes %s unsupported", (text, range) => {
    const { result, issues } = format.read(text);
    expect(result).toBeUndefined();
    expect(issues[0]).toEqual({ kind: "unsupported", range });
  });

  test("writes its beads as their contents", () => {
    const strand: Strand = [
      ...chars("2"),
      bead(fraction, {}, { numerator: chars("π"), denominator: chars("x+1") }),
    ];
    expect(format.write(strand)).toEqual({
      result: "2{\\pi x+1}",
      issues: [{ kind: "unwritten", beadType: "fraction", path: [], index: 1 }],
    });
  });
});

describe("chained into structs", () => {
  const x = symbol("x");
  const structsOf = (text: string) =>
    parseStructs(
      latex().read(text).result!,
      resolveGrammar([defaultGrammar()]).parselets,
      {},
    ).result;

  test.each<[string, Node]>([
    ["2x+1", add(multiply.implicit(integer(2), x), integer(1))],
    ["a-b", add(symbol("a"), negate(symbol("b")))],
    ["a+b-c", add(symbol("a"), symbol("b"), negate(symbol("c")))],
    ["3-2", add(integer(3), integer(-2))],
    ["\\frac{1}{2}", rationalFraction(1, 2)],
    ["\\frac{x+1}{2}", divide(add(x, integer(1)), integer(2))],
    ["3\\frac{5}{8}", mixed(3, 5, 8)],
    ["\\sqrt{x}", sqrt(x)],
    ["\\sqrt[3]{x}", root(x, integer(3))],
    ["x^{10}", power(x, integer(10))],
    ["x_1^2", power(symbol("x", integer(1)), integer(2))],
    ["\\left(x+1\\right)^2", power(grouped(add(x, integer(1))), integer(2))],
    ["\\sin^2x", power.onFunction(call.bare(constants.sin, x), integer(2))],
    ["\\log_2x", call.bare(constants.log, x, integer(2))],
    ["\\left|x\\right|", abs(x)],
    ["\\{1,2\\}", finiteSet(integer(1), integer(2))],
    ["x=\\pi", eq(x, constants.pi)],
    [
      "\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}",
      matrixNode([
        [integer(1), integer(2)],
        [integer(3), integer(4)],
      ]),
    ],
  ])("%s", (text, expected) => {
    expect(structsOf(text)).toEqual(expected);
  });
});
