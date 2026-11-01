import { describe, expect, test } from "vitest";
import {
  add,
  chain,
  eq,
  finiteSet,
  ge,
  grouped,
  gt,
  integer,
  interval,
  le,
  lt,
  matrix,
  multiply,
  ne,
  negate,
  subtract,
  symbol,
  system,
  tuple,
  type Node,
} from "@math-libraries/structs";
import {
  bead,
  fraction as fractionBead,
  matrix as matrixBead,
  system as systemBead,
  defaultBracketParselet,
  defaultParselets,
  defineBracketParselet,
  finiteSetParselet,
  parseStructs,
  type PathStep,
  type Strand,
} from "./index.js";
import { chars } from "./fixtures/index.js";

// Brackets, commas, relations, matrices and systems (#158), through
// `parseStructs`. Expected structs are written by hand from #150's mappings.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultParselets, {});

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

const x = symbol("x");
const a = symbol("a");
const b = symbol("b");

describe("brackets", () => {
  test.each<[string, Node]>([
    ["(x+1)", grouped(add(x, integer(1)))],
    ["(x)", grouped(x)],
    ["[x]", grouped(x, "square")],
    ["(2)+1", add(grouped(integer(2)), integer(1))],
    ["2+(x+1)+3", add(integer(2), grouped(add(x, integer(1))), integer(3))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each<[string, Node]>([
    ["2(x+1)", multiply.implicit(integer(2), grouped(add(x, integer(1))))],
    ["(a)(b)", multiply.implicit(grouped(a), grouped(b))],
    [
      "(x+1)(x−1)",
      multiply.implicit(
        grouped(add(x, integer(1))),
        grouped(subtract(x, integer(1))),
      ),
    ],
    ["(2)3", multiply.implicit(grouped(integer(2)), integer(3))],
    ["x(1,2)", multiply.implicit(x, grouped(tuple(integer(1), integer(2))))],
    ["-(x)", negate(grouped(x))],
    ["(-2)", grouped(integer(-2))],
  ])("side by side: %s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test("(x) is from its brackets and x from what's between them", () => {
    // The x inside isn't in the struct, so it shows through a sum beside it.
    const { rangeAt } = parsed("(x)+x");
    expect(rangeAt(["args", 0])).toEqual(range([], 0, 3));
    expect(rangeAt(["args", 1])).toEqual(range([], 4, 5));
  });
});

describe("commas", () => {
  test.each<[string, Node]>([
    ["1,2", tuple(integer(1), integer(2))],
    ["1,2,3", tuple(integer(1), integer(2), integer(3))],
    ["a+1,b", tuple(add(a, integer(1)), b)],
    ["(1,2),3", tuple(grouped(tuple(integer(1), integer(2))), integer(3))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each([
    ["1,", 1, 2],
    [",1", 0, 1],
  ])("%s is missing an operand", (text, start, end) => {
    expect(parsed(text).issues).toEqual([
      { kind: "missingOperand", range: range([], start, end) },
    ]);
  });
});

describe("brackets around commas", () => {
  test.each<[string, Node]>([
    ["(1,2)", grouped(tuple(integer(1), integer(2)))],
    ["(a,b,x)", grouped(tuple(a, b, x))],
    ["[a,b]", interval("[", a, b, "]")],
    ["(a,b]", interval("(", a, b, "]")],
    ["[a,b)", interval("[", a, b, ")")],
    ["[1,2,3]", grouped(tuple(integer(1), integer(2), integer(3)), "square")],
    ["[a,b]+1", add(interval("[", a, b, "]"), integer(1))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test("() is empty", () => {
    expect(parsed("()").issues).toEqual([
      { kind: "empty", range: range([], 0, 2) },
    ]);
  });

  test("an interval is from its brackets", () => {
    expect(parsed("[a,b]").rangeAt([])).toEqual(range([], 0, 5));
    expect(parsed("[a,b]").rangeAt(["upper"])).toEqual(range([], 3, 4));
  });

  test("an option makes (a, b) an open interval", () => {
    const openPairs = defineBracketParselet({ roundPair: "interval" });
    const parselets = defaultParselets.map((parselet) =>
      parselet === defaultBracketParselet ? openPairs : parselet,
    );
    const parse = (text: string) =>
      parseStructs(chars(text), parselets, {}).result;
    expect(parse("(a,b)")).toEqual(interval("(", a, b, ")"));
    expect(parse("(a,b,x)")).toEqual(grouped(tuple(a, b, x)));
    expect(parse("[a,b)")).toEqual(interval("[", a, b, ")"));
  });
});

describe("finite sets", () => {
  test.each<[string, Node]>([
    ["{}", finiteSet()],
    ["{x}", finiteSet(x)],
    ["{x+1}", finiteSet(add(x, integer(1)))],
    ["{1,2}", finiteSet(integer(1), integer(2))],
    ["{a,b,x}", finiteSet(a, b, x)],
    ["{(1,2)}", finiteSet(grouped(tuple(integer(1), integer(2))))],
    ["{1,2}+1", add(finiteSet(integer(1), integer(2)), integer(1))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  describe("without the finite-set parselet, braces are curly grouping", () => {
    const withoutSets = defaultParselets.filter(
      (parselet) => parselet !== finiteSetParselet,
    );
    const parse = (text: string) => parseStructs(chars(text), withoutSets, {});

    test.each<[string, Node]>([
      ["{x}", grouped(x, "curly")],
      ["{1,2}", grouped(tuple(integer(1), integer(2)), "curly")],
      ["{a,b,x}", grouped(tuple(a, b, x), "curly")],
    ])("%s", (text, expected) => {
      expect(parse(text).result).toEqual(expected);
    });

    test("{} is empty", () => {
      expect(parse("{}").issues).toEqual([
        { kind: "empty", range: range([], 0, 2) },
      ]);
    });
  });
});

describe("unmatched brackets", () => {
  test.each([
    ["(1", [0, 2]],
    ["(", [0, 1]],
    ["1)", [1, 2]],
    ["(1))", [3, 4]],
    ["(1]", [2, 3]],
    ["[1)", [2, 3]],
    ["{1,2)", [4, 5]],
    ["[1,2}", [4, 5]],
    ["2×(x+1", [2, 6]],
    ["(]", [0, 2]],
    ["{)", [0, 2]],
    [")", [0, 1]],
    [")1", [0, 1]],
    ["]x", [0, 1]],
  ])("%s", (text, [start, end]) => {
    const { result, issues } = parsed(text);
    expect(result).toBeUndefined();
    expect(issues).toEqual([
      { kind: "unmatchedBracket", range: range([], start!, end!) },
    ]);
  });

  test("what's after an unmatched bracket is a fragment", () => {
    expect(parsed("(x+1").fragments).toEqual([
      { result: add(x, integer(1)), range: range([], 1, 4) },
    ]);
  });

  test("a closing bracket at the start of a slot is unmatched", () => {
    const strand = [
      bead(
        fractionBead,
        {},
        { numerator: chars(")"), denominator: chars("2") },
      ),
    ];
    expect(parseStructs(strand, defaultParselets, {}).issues).toEqual([
      {
        kind: "unmatchedBracket",
        range: range([{ bead: 0, slot: "numerator" }], 0, 1),
      },
    ]);
  });

  test("a closing bracket after an operator leaves the operator's issue", () => {
    // Only a closing bracket at the start of a strand surely has no partner:
    // after skipping the `(` of `(1+)`, its `)` has one.
    expect(parsed("1+)").issues[0]).toEqual({
      kind: "missingOperand",
      range: range([], 1, 2),
    });
    expect(parsed("(1+)").issues.map((issue) => issue.kind)).not.toContain(
      "unmatchedBracket",
    );
  });

  test("an issue inside the brackets hides the unmatched bracket", () => {
    expect(parsed("(1+").issues).toEqual([
      { kind: "missingOperand", range: range([], 2, 3) },
    ]);
  });
});

describe("relations", () => {
  const c = symbol("c");

  test.each<[string, Node]>([
    ["x=2", eq(x, integer(2))],
    ["a≠b", ne(a, b)],
    ["a<b", lt(a, b)],
    ["a≤b", le(a, b)],
    ["a>b", gt(a, b)],
    ["a≥b", ge(a, b)],
    ["x+1=2", eq(add(x, integer(1)), integer(2))],
    ["1<x≤3", chain(integer(1), "lt", x, "le", integer(3))],
    ["a=b=c", chain(a, "eq", b, "eq", c)],
    ["1<x>0", chain(integer(1), "lt", x, "gt", integer(0))],
    ["(a=b)=c", eq(grouped(eq(a, b)), c)],
    ["x=1,2", tuple(eq(x, integer(1)), integer(2))],
    ["(x=1)", grouped(eq(x, integer(1)))],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each([
    ["x=", 1, 2],
    ["=x", 0, 1],
    ["a<b≤", 3, 4],
  ])("%s is missing an operand", (text, start, end) => {
    expect(parsed(text).issues).toEqual([
      { kind: "missingOperand", range: range([], start, end) },
    ]);
  });
});

describe("matrices and systems", () => {
  /** A matrix bead with the text of each entry, row by row. */
  const grid = (...rows: string[][]) =>
    bead(
      matrixBead,
      {},
      { cells: rows.map((row) => row.map((text) => ({ entry: chars(text) }))) },
    );
  /** A system bead with the text of each equation. */
  const lines = (...equations: string[]) =>
    bead(
      systemBead,
      {},
      { equations: equations.map((text) => ({ equation: chars(text) })) },
    );
  const y = symbol("y");
  const cell = (row: number, col: number) => ({
    bead: 0,
    array: "cells",
    row,
    col,
    slot: "entry",
  });
  const line = (item: number) => ({
    bead: 2,
    array: "equations",
    item,
    slot: "equation",
  });
  const parseBeads = (strand: Strand) =>
    parseStructs(strand, defaultParselets, {});

  test("a matrix bead is a matrix", () => {
    expect(parseBeads([grid(["1", "x"], ["2", "3"])]).result).toEqual(
      matrix([
        [integer(1), x],
        [integer(2), integer(3)],
      ]),
    );
  });

  test("a matrix entry's range is in its slot", () => {
    expect(parseBeads([grid(["1", "x+1"])]).rangeAt(["rows", 0, 1])).toEqual(
      range([cell(0, 1)], 0, 3),
    );
  });

  test("a blank matrix entry is empty", () => {
    expect(parseBeads([grid(["1", ""])]).issues).toEqual([
      { kind: "empty", range: range([cell(0, 1)], 0, 0) },
    ]);
  });

  test("a system bead of equations is a system", () => {
    const parsedSystem = parseBeads([...chars("2×"), lines("x+y=2", "x<y")]);
    expect(parsedSystem.result).toEqual(
      multiply.times(integer(2), system(eq(add(x, y), integer(2)), lt(x, y))),
    );
    expect(
      parsedSystem.rangeAt(["args", 1, "relations", 1, "operands", 1]),
    ).toEqual(range([line(1)], 2, 3));
  });

  test("a system slot that isn't a relation is an issue", () => {
    const { result, issues } = parseBeads([lines("x=1", "2")]);
    expect(result).toBeUndefined();
    expect(issues).toEqual([{ kind: "notARelation", range: range([], 0, 1) }]);
  });
});
