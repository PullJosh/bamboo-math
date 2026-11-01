import { describe, expect, test } from "vitest";
import {
  abs,
  add,
  apply,
  decimal,
  divide,
  fraction as fractionOf,
  grouped,
  integer,
  multiply,
  power,
  root,
  sqrt,
  symbol,
  visit,
  type Node,
} from "@math-libraries/structs";
import { definePostfixParselet } from "@math-libraries/parse";
import {
  bead,
  defaultParselets,
  fraction,
  isChar,
  parseStructs,
  productBindingPower,
  radical,
  scriptBindingPower,
  subsup,
  type PathStep,
  type Position,
  type Strand,
  type StructsParselet,
} from "./index.js";
import { chars } from "./fixtures/index.js";

/** A path step into slot `slot` of the bead at `index`. */
const into = (index: number, slot: string) => ({ bead: index, slot });

/** The range from gap `start` to gap `end` of the strand at `path`. */
const range = (path: PathStep[], start: number, end: number) => ({
  start: { path, gap: start },
  end: { path, gap: end },
});

// Beads with slots, and decimals (#156), through `parseStructs`. Expected
// structs are written by hand from #150's mappings.

const parsed = (strand: Strand) => parseStructs(strand, defaultParselets, {});

/** A fraction bead with the text of its numerator and denominator. */
const over = (numerator: string, denominator: string) =>
  bead(
    fraction,
    {},
    { numerator: chars(numerator), denominator: chars(denominator) },
  );

const x = symbol("x");

describe("decimals", () => {
  test.each<[string, Node]>([
    ["3.14", decimal("3.14")],
    [".5", decimal(".5")],
    ["30.", decimal("30.")],
    ["0.50", decimal("0.50")],
    ["1+.5", add(integer(1), decimal(".5"))],
    ["2×0.1", multiply.times(integer(2), decimal("0.1"))],
  ])("%s", (text, expected) => {
    expect(parsed(chars(text)).result).toEqual(expected);
  });

  test.each(["1.2.3", "1..2", ".", "1+."])("%s doesn't parse", (text) => {
    expect(parsed(chars(text)).result).toBeUndefined();
  });

  test("a second point is unexpected", () => {
    const { issues, fragments } = parsed(chars("1.2.3"));
    expect(issues).toEqual([{ kind: "unexpected", range: range([], 3, 4) }]);
    expect(fragments).toEqual([
      { result: decimal("1.2"), range: range([], 0, 3) },
      { result: integer(3), range: range([], 4, 5) },
    ]);
  });

  test("a decimal is from all its digits and its point", () => {
    expect(parsed(chars("1+3.14")).rangeAt(["args", 1])).toEqual(
      range([], 2, 6),
    );
  });
});

describe("fractions", () => {
  test.each<[string, Strand, Node]>([
    ["½", [over("1", "2")], fractionOf(1, 2)],
    ["2/4 stays as written", [over("2", "4")], fractionOf(2, 4)],
    ["x/2", [over("x", "2")], divide.fraction(x, integer(2))],
    [
      "1/0 is a division, not a rational",
      [over("1", "0")],
      divide.fraction(integer(1), integer(0)),
    ],
    [
      "x+1 over 2",
      [over("x+1", "2")],
      divide.fraction(add(x, integer(1)), integer(2)),
    ],
    [
      "a fraction in a fraction",
      [
        bead(
          fraction,
          {},
          { numerator: [over("1", "2")], denominator: chars("3") },
        ),
      ],
      divide.fraction(fractionOf(1, 2), integer(3)),
    ],
    [
      "1 + ½ × 4",
      [...chars("1+"), over("1", "2"), ...chars("×4")],
      add(integer(1), multiply.times(fractionOf(1, 2), integer(4))),
    ],
  ])("%s", (_, strand, expected) => {
    expect(parsed(strand).result).toEqual(expected);
  });
});

/** A radical bead with the text of its radicand, and of its index if any. */
const rad = (radicand: string, index?: string) =>
  bead(
    radical,
    {},
    {
      radicand: chars(radicand),
      ...(index !== undefined && { index: chars(index) }),
    },
  );

describe("radicals", () => {
  test.each<[string, Strand, Node]>([
    ["√x", [rad("x")], sqrt(x)],
    ["∛x", [rad("x", "3")], root(x, integer(3))],
    ["the nth root of x", [rad("x", "n")], root(x, symbol("n"))],
    ["√(x+1)", [rad("x+1")], sqrt(add(x, integer(1)))],
    [
      "2×√2",
      [...chars("2×"), rad("2")],
      multiply.times(integer(2), sqrt(integer(2))),
    ],
  ])("%s", (_, strand, expected) => {
    expect(parsed(strand).result).toEqual(expected);
  });

  test("a square root's 2, written nowhere, is from the radical bead", () => {
    const { rangeAt } = parsed([...chars("1+"), rad("x")]);
    expect(rangeAt(["args", 1, "args", 1])).toEqual(range([], 2, 3));
  });

  test.each<Position>([
    { path: [], gap: 2 },
    { path: [], gap: 3 },
  ])("around %j is the square root, not its 2", (position) => {
    expect(
      parsed([...chars("1+"), rad("x")]).nodeAround(position)?.path,
    ).toEqual(["args", 1]);
  });

  test("an index that doesn't parse doesn't make a square root", () => {
    expect(parsed([rad("x", "3+")]).result).toBeUndefined();
  });
});

/** A script bead with the text of its subscript and superscript, if any. */
const script = (scripts: { sub?: string; sup?: string }) =>
  bead(
    subsup,
    {},
    {
      ...(scripts.sub !== undefined && { sub: chars(scripts.sub) }),
      ...(scripts.sup !== undefined && { sup: chars(scripts.sup) }),
    },
  );

// Bars pair within their own strand, so a bar open around a slot doesn't
// make a `|` inside it close.
describe("absolute value bars in slots", () => {
  const bar = chars("|");
  test.each<[string, Strand, Node]>([
    [
      "|2|x|/3|",
      [...bar, over("2|x|", "3"), ...bar],
      abs(divide.fraction(multiply.implicit(integer(2), abs(x)), integer(3))),
    ],
    [
      "||2|x||/3|",
      [...bar, over("|2|x||", "3"), ...bar],
      abs(
        divide.fraction(abs(multiply.implicit(integer(2), abs(x))), integer(3)),
      ),
    ],
    [
      "|√x|x||",
      [...bar, rad("x|x|"), ...bar],
      abs(sqrt(multiply.implicit(x, abs(x)))),
    ],
  ])("%s", (_, strand, expected) => {
    expect(parsed(strand).result).toEqual(expected);
  });
});

describe("scripts", () => {
  const n = symbol("n");

  test.each<[string, Strand, Node]>([
    ["x₁", [...chars("x"), script({ sub: "1" })], symbol("x", integer(1))],
    [
      "x with subscript n+1",
      [...chars("x"), script({ sub: "n+1" })],
      symbol("x", add(n, integer(1))),
    ],
    ["x²", [...chars("x"), script({ sup: "2" })], power(x, integer(2))],
    [
      "x₁²",
      [...chars("x"), script({ sub: "1", sup: "2" })],
      power(symbol("x", integer(1)), integer(2)),
    ],
    [
      "2²",
      [...chars("2"), script({ sup: "2" })],
      power(integer(2), integer(2)),
    ],
    [
      "½²",
      [over("1", "2"), script({ sup: "2" })],
      power(fractionOf(1, 2), integer(2)),
    ],
    [
      "x to the n+1",
      [...chars("x"), script({ sup: "n+1" })],
      power(x, add(n, integer(1))),
    ],
    [
      "2×x²",
      [...chars("2×x"), script({ sup: "2" })],
      multiply.times(integer(2), power(x, integer(2))),
    ],
    [
      "1+x²",
      [...chars("1+x"), script({ sup: "2" })],
      add(integer(1), power(x, integer(2))),
    ],
    [
      "(x+1)²",
      [...chars("(x+1)"), script({ sup: "2" })],
      power(grouped(add(x, integer(1))), integer(2)),
    ],
  ])("%s", (_, strand, expected) => {
    expect(parsed(strand).result).toEqual(expected);
  });

  test.each<[string, Strand]>([
    ["a subscript after a number", [...chars("2"), script({ sub: "1" })]],
    [
      "a subscript after a subscript",
      [...chars("x"), script({ sub: "1" }), script({ sub: "2" })],
    ],
    [
      "a subscript after a power",
      [...chars("x"), script({ sup: "2" }), script({ sub: "1" })],
    ],
    ["a script bead with no scripts", [...chars("x"), script({})]],
    ["a script with nothing before it", [script({ sup: "2" })]],
    [
      "a superscript that doesn't parse",
      [...chars("x"), script({ sup: "2+" })],
    ],
  ])("%s doesn't parse", (_, strand) => {
    expect(parsed(strand).result).toBeUndefined();
  });

  test("a subscript after anything but a symbol is unsupported", () => {
    expect(parsed([...chars("2"), script({ sub: "1" })]).issues).toEqual([
      { kind: "unsupported", range: range([], 1, 2) },
    ]);
  });

  test("a parselet of your own binds between products and scripts", () => {
    const factorial: StructsParselet = definePostfixParselet({
      bindingPower: (productBindingPower + scriptBindingPower) / 2,
      parse: (reader, left) =>
        reader.consume(isChar("!")) ? apply("factorial", [left]) : undefined,
    });
    const strand = [...chars("2×x"), script({ sup: "2" }), ...chars("!")];
    expect(
      parseStructs(strand, [...defaultParselets, factorial], {}).result,
    ).toEqual(
      multiply.times(integer(2), apply("factorial", [power(x, integer(2))])),
    );
  });

  describe("source ranges", () => {
    const strand = [...chars("1+x"), script({ sub: "1", sup: "2" })];

    test.each<[(string | number)[], ReturnType<typeof range>]>([
      [["args", 1], range([], 2, 4)],
      [["args", 1, "args", 0], range([], 2, 4)],
      [["args", 1, "args", 0, "subscript"], range([into(3, "sub")], 0, 1)],
      [["args", 1, "args", 1], range([into(3, "sup")], 0, 1)],
    ])("the node at %j is from %j", (path, expected) => {
      expect(parsed(strand).rangeAt(path)).toEqual(expected);
    });

    test.each<[Position, (string | number)[]]>([
      [{ path: [], gap: 3 }, ["args", 1]],
      [{ path: [into(3, "sub")], gap: 1 }, ["args", 1, "args", 0, "subscript"]],
      [{ path: [into(3, "sup")], gap: 0 }, ["args", 1, "args", 1]],
    ])("the smallest node around %j is the one at %j", (position, path) => {
      expect(parsed(strand).nodeAround(position)?.path).toEqual(path);
    });

    test("x in x² has its own range", () => {
      const { rangeAt } = parsed([...chars("x"), script({ sup: "2" })]);
      expect(rangeAt([])).toEqual(range([], 0, 2));
      expect(rangeAt(["args", 0])).toEqual(range([], 0, 1));
    });
  });
});

describe("source ranges in slots", () => {
  const strand = [...chars("1+"), over("x+1", "2")];

  test.each<[string, Strand]>([
    ["1 + (x+1)/2", strand],
    ["½", [over("1", "2")]],
    ["√x + ∛y", [rad("x"), ...chars("+"), rad("y", "3")]],
    ["x₁²", [...chars("x"), script({ sub: "1", sup: "2" })]],
    ["3.14 over x²", [over("3.14", "x")]],
  ])("every node in %s has a range", (_, beads) => {
    const { result, rangeAt } = parsed(beads);
    const missing: unknown[] = [];
    visit(result!, (_node, path) => {
      if (rangeAt(path) === undefined) missing.push(path);
    });
    expect(missing).toEqual([]);
  });

  test.each<[(string | number)[], ReturnType<typeof range>]>([
    [["args", 1], range([], 2, 3)],
    [["args", 1, "args", 0], range([into(2, "numerator")], 0, 3)],
    [["args", 1, "args", 0, "args", 1], range([into(2, "numerator")], 2, 3)],
    [["args", 1, "args", 1], range([into(2, "denominator")], 0, 1)],
  ])("the node at %j is from %j", (path, expected) => {
    expect(parsed(strand).rangeAt(path)).toEqual(expected);
  });

  test("point into slots of slots", () => {
    const nested = [
      bead(
        fraction,
        {},
        { numerator: chars("a"), denominator: [over("b", "c")] },
      ),
    ];
    expect(parsed(nested).rangeAt(["args", 1, "args", 1])).toEqual(
      range([into(0, "denominator"), into(0, "denominator")], 0, 1),
    );
  });

  test.each<[Position, (string | number)[]]>([
    [{ path: [], gap: 2 }, ["args", 1]],
    [{ path: [], gap: 3 }, ["args", 1]],
    [
      { path: [into(2, "numerator")], gap: 0 },
      ["args", 1, "args", 0, "args", 0],
    ],
    [
      { path: [into(2, "numerator")], gap: 3 },
      ["args", 1, "args", 0, "args", 1],
    ],
    [{ path: [into(2, "denominator")], gap: 1 }, ["args", 1, "args", 1]],
  ])("the smallest node around %j is the one at %j", (position, path) => {
    expect(parsed(strand).nodeAround(position)?.path).toEqual(path);
  });

  test("a rational from a fraction bead is around positions in its slots", () => {
    const half = [...chars("1+"), over("1", "2")];
    expect(
      parsed(half).nodeAround({ path: [into(2, "denominator")], gap: 0 })?.path,
    ).toEqual(["args", 1]);
  });
});

describe("slots that don't parse", () => {
  test.each<[string, Strand, PathStep[], { kind: string; start: number }]>([
    [
      "a blank denominator",
      [over("1", "")],
      [into(0, "denominator")],
      {
        kind: "empty",
        start: 0,
      },
    ],
    [
      "a blank numerator",
      [over("", "2")],
      [into(0, "numerator")],
      {
        kind: "empty",
        start: 0,
      },
    ],
    [
      "a blank radicand",
      [rad("")],
      [into(0, "radicand")],
      {
        kind: "empty",
        start: 0,
      },
    ],
    [
      "a blank index",
      [rad("x", "")],
      [into(0, "index")],
      {
        kind: "empty",
        start: 0,
      },
    ],
    [
      "a blank superscript",
      [...chars("x"), script({ sup: "" })],
      [into(1, "sup")],
      { kind: "empty", start: 0 },
    ],
    [
      "a blank denominator in a sum",
      [...chars("1+"), over("1", "")],
      [into(2, "denominator")],
      { kind: "empty", start: 0 },
    ],
    [
      "a slot stuck before its end",
      [over("1", "2.3.4")],
      [into(0, "denominator")],
      { kind: "unexpected", start: 3 },
    ],
  ])("%s gives an issue in the slot", (_, strand, path, { kind, start }) => {
    const { result, issues } = parsed(strand);
    expect(result).toBeUndefined();
    const end = kind === "empty" ? start : start + 1;
    expect(issues).toEqual([{ kind, range: range(path, start, end) }]);
  });

  test("an issue deep in a slot is the one reported", () => {
    const strand = [over("1", ""), ...chars("+")];
    const nested = [
      bead(fraction, {}, { numerator: strand, denominator: chars("2") }),
    ];
    expect(parsed(nested).issues).toEqual([
      {
        kind: "empty",
        range: range([into(0, "numerator"), into(0, "denominator")], 0, 0),
      },
    ]);
  });
});
