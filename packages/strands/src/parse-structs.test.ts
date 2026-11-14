import { describe, expect, test } from "vitest";
import {
  add,
  apply,
  divide,
  factorial,
  integer,
  multiply,
  negate,
  nodeAt,
  plusMinus,
  subtract,
  symbol,
  visit,
  type Node,
} from "@math-libraries/structs";
import { defineInfixParselet } from "@math-libraries/parse";
import {
  bead,
  defaultParselets,
  defineInfixOperatorParselet,
  defineMissingLeftOperandParselet,
  defineUnsupportedBeadParselet,
  integral,
  isChar,
  limit,
  parseStructs,
  piecewise,
  productBindingPower,
  sum,
  sumBindingPower,
  timesParselet,
  type Strand,
  type StructsParselet,
} from "./index.js";
import * as beads from "./index.js";
import { chars } from "./fixtures/index.js";

// Beads → structs (#153, #155), through `parseStructs`. Expected structs are
// written by hand from #150's mappings.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultParselets, {});

const a = symbol("a");
const b = symbol("b");
const c = symbol("c");

describe("leaves", () => {
  test.each<[string, Node]>([
    ["7", integer(7)],
    ["2026", integer(2026)],
    ["x", symbol("x")],
    ["θ", symbol("θ")],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });
});

describe("operators", () => {
  test.each<[string, Node]>([
    ["2+3×4", add(integer(2), multiply.times(integer(3), integer(4)))],
    ["2×3+4", add(multiply.times(integer(2), integer(3)), integer(4))],
    ["a−b−c", subtract(subtract(a, b), c)],
    ["a-b-c", subtract(subtract(a, b), c)],
    ["8÷4÷2", divide.obelus(divide.obelus(integer(8), integer(4)), integer(2))],
    ["a+b−c", subtract(add(a, b), c)],
    ["a−b+c", add(subtract(a, b), c)],
    ["a±b", plusMinus(a, b)],
    ["a±b±c", plusMinus(plusMinus(a, b), c)],
    ["a+b±c", plusMinus(add(a, b), c)],
    ["a±2b", plusMinus(a, multiply.implicit(integer(2), b))],
    ["3!", factorial(integer(3))],
    ["2n!", multiply.implicit(integer(2), factorial(symbol("n")))],
    ["-3!", negate(factorial(integer(3)))],
    ["n!+1", add(factorial(symbol("n")), integer(1))],
    ["3!!", factorial(factorial(integer(3)))],
    ["2*3", multiply.times(integer(2), integer(3))],
    ["2·3", multiply.dot(integer(2), integer(3))],
    ["2⋅3", multiply.dot(integer(2), integer(3))],
    [
      "2÷3×4",
      multiply.times(divide.obelus(integer(2), integer(3)), integer(4)),
    ],
  ])("%s", (text, expected) => {
    expect(parsed(text).result).toEqual(expected);
  });

  test.each<[string, Node]>([
    ["a+b+c", add(a, b, c)],
    ["2×3×4", multiply.times(integer(2), integer(3), integer(4))],
    ["2×3*4", multiply.times(integer(2), integer(3), integer(4))],
    ["2·3⋅4", multiply.dot(integer(2), integer(3), integer(4))],
    ["2×3·4", multiply.dot(multiply.times(integer(2), integer(3)), integer(4))],
  ])(
    "an associative operation written the same way is one: %s",
    (text, expected) => {
      expect(parsed(text).result).toEqual(expected);
    },
  );
});

describe("built-in binding powers", () => {
  test("are exported by name, from loosest to tightest as #150 lists them", () => {
    const loosestFirst = [
      "commaBindingPower",
      "relationBindingPower",
      "sumBindingPower",
      "productBindingPower",
      "implicitProductBindingPower",
      "unaryMinusBindingPower",
      "scriptBindingPower",
    ] as const;
    const powers = loosestFirst.map((name) => beads[name]);
    for (const power of powers) expect(power).toBeTypeOf("number");
    powers.slice(1).forEach((power, i) => {
      expect(power).toBeGreaterThan(powers[i]!);
    });
  });
});

describe("parselets of your own", () => {
  // `%` as an operator of the author's, binding between sums and products.
  const mod: StructsParselet = defineInfixParselet({
    bindingPower: (sumBindingPower + productBindingPower) / 2,
    associativity: "left",
    parse(reader, left) {
      if (!reader.consume(isChar("%"))) return undefined;
      const right = reader.parseRight();
      return right && apply("mod", [left, right]);
    },
  });

  test("sit beside the built-ins at a binding power between theirs", () => {
    expect(
      parseStructs(chars("1+2×3%4"), [...defaultParselets, mod], {}).result,
    ).toEqual(
      add(
        integer(1),
        apply("mod", [multiply.times(integer(2), integer(3)), integer(4)]),
      ),
    );
  });

  test("made with defineInfixOperatorParselet, flatten as the built-ins do", () => {
    // `&` as another way to write addition, which is associative.
    const and = defineInfixOperatorParselet({
      chars: ["&"],
      bindingPower: sumBindingPower,
      build: (left, right) => apply("add", [left, right]),
    });
    const parselets = [...defaultParselets, and];
    expect(parseStructs(chars("1&2&3"), parselets, {}).result).toEqual(
      add(integer(1), integer(2), integer(3)),
    );
    expect(parseStructs(chars("1&"), parselets, {}).issues).toEqual([
      { kind: "missingOperand", range: range(1, 2) },
    ]);
  });

  test("are missing a left operand as the built-ins are", () => {
    const and = defineInfixOperatorParselet({
      chars: ["&"],
      bindingPower: sumBindingPower,
      build: (left, right) => apply("add", [left, right]),
    });
    const parselets = [
      defineMissingLeftOperandParselet([and]),
      ...defaultParselets,
      and,
    ];
    expect(parseStructs(chars("&3"), parselets, {}).issues).toEqual([
      { kind: "missingOperand", range: range(0, 1) },
    ]);
  });

  test("replace a built-in by leaving it out", () => {
    const withoutTimes = defaultParselets.filter((p) => p !== timesParselet);
    expect(parseStructs(chars("2×3"), withoutTimes, {}).result).toBeUndefined();
  });
});

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
});

describe("source ranges", () => {
  test.each<[string, (string | number)[], ReturnType<typeof range>]>([
    ["2+3×4", [], range(0, 5)],
    ["2+3×4", ["args", 0], range(0, 1)],
    ["2+3×4", ["args", 1], range(2, 5)],
    ["2+3×4", ["args", 1, "args", 0], range(2, 3)],
    ["2+3×4", ["args", 1, "args", 1], range(4, 5)],
    ["12−345", ["args", 1], range(3, 6)],
    ["a+b+c", ["args", 2], range(4, 5)],
  ])("in %s, the node at %j is from %j", (text, path, expected) => {
    expect(parsed(text).rangeAt(path)).toEqual(expected);
  });

  test.each(["2+3×4", "a−b−c", "8÷4÷2", "a+b+c", "2×3·4"])(
    "every node in %s has a range",
    (text) => {
      const { result, rangeAt } = parsed(text);
      const missing: unknown[] = [];
      visit(result!, (_, path) => {
        if (rangeAt(path) === undefined) missing.push(path);
      });
      expect(missing).toEqual([]);
    },
  );

  test("issues and fragments have ranges in positions", () => {
    const { result, issues, fragments } = parsed("12+");
    expect(result).toBeUndefined();
    expect(issues).toEqual([{ kind: "missingOperand", range: range(2, 3) }]);
    expect(fragments).toEqual([{ result: integer(12), range: range(0, 2) }]);
  });

  test("a path with no node has no range", () => {
    expect(parsed("2+3").rangeAt(["args", 2])).toBeUndefined();
  });

  test("nodes in a fragment have ranges, by their path in the fragment", () => {
    const { fragments, rangeAt } = parsed("2+3@x−1");
    const [first, second] = fragments.map((fragment) => fragment.result);
    expect(rangeAt([], first)).toEqual(range(0, 3));
    expect(rangeAt(["args", 1], first)).toEqual(range(2, 3));
    expect(rangeAt([], second)).toEqual(range(4, 7));
    expect(rangeAt(["args", 0], second)).toEqual(range(4, 5));
  });

  test("without a fragment, a path is in the complete result", () => {
    expect(parsed("2+3@x").rangeAt([])).toBeUndefined();
  });

  test("a node that isn't the result or a fragment has no ranges", () => {
    expect(parsed("2+3").rangeAt([], integer(2))).toBeUndefined();
  });
});

describe("the smallest node around a position", () => {
  test.each<[string, number, (string | number)[]]>([
    ["2+3×4", 0, ["args", 0]],
    ["2+3×4", 1, ["args", 0]],
    ["2+3×4", 2, ["args", 1, "args", 0]],
    ["2+3×4", 3, ["args", 1, "args", 0]],
    ["2+3×4", 4, ["args", 1, "args", 1]],
    ["2+3×4", 5, ["args", 1, "args", 1]],
    ["12+3", 1, ["args", 0]],
  ])("in %s, around gap %i is the node at %j", (text, gap, path) => {
    expect(parsed(text).nodeAround({ path: [], gap })?.path).toEqual(path);
  });

  test("the node found is the one at its path", () => {
    const { result, nodeAround } = parsed("2+3×4");
    const found = nodeAround({ path: [], gap: 4 });
    expect(found?.node).toEqual(integer(4));
    expect(found?.node).toBe(nodeAt(result!, ["args", 1, "args", 1]));
  });

  test.each([
    { path: [{ bead: 0, slot: "sup" }], gap: 0 },
    { path: [], gap: 4 },
  ])("nothing is around %j, which isn't in the contents", (position) => {
    expect(parsed("2+3").nodeAround(position)).toBeUndefined();
  });

  test("the node found is in the result", () => {
    const { result, nodeAround } = parsed("2+3");
    expect(nodeAround({ path: [], gap: 0 })?.root).toBe(result);
  });

  test.each<[number, number, (string | number)[]]>([
    [0, 0, ["args", 0]],
    [3, 0, ["args", 1]],
    [4, 1, ["args", 0]],
    [7, 1, ["args", 1]],
  ])(
    "when the whole doesn't parse, around gap %i is a node in fragment %i at %j",
    (gap, fragment, path) => {
      const { fragments, nodeAround } = parsed("2+3@x−1");
      const found = nodeAround({ path: [], gap });
      expect(found?.root).toBe(fragments[fragment]!.result);
      expect(found?.path).toEqual(path);
    },
  );

  test("nothing is around a position outside every fragment", () => {
    expect(parsed("2+").nodeAround({ path: [], gap: 2 })).toBeUndefined();
  });
});

describe("issues and fragments", () => {
  const parsedStrand = (strand: Strand) =>
    parseStructs(strand, defaultParselets, {});

  test("a blank input is empty", () => {
    const { result, issues, fragments } = parsed("");
    expect(result).toBeUndefined();
    expect(issues).toEqual([{ kind: "empty", range: range(0, 0) }]);
    expect(fragments).toEqual([]);
  });

  test.each<[string, ReturnType<typeof range>, Node, ReturnType<typeof range>]>(
    [
      ["2+", range(1, 2), integer(2), range(0, 1)],
      ["2−", range(1, 2), integer(2), range(0, 1)],
      ["2×", range(1, 2), integer(2), range(0, 1)],
      ["2÷", range(1, 2), integer(2), range(0, 1)],
      ["2±", range(1, 2), integer(2), range(0, 1)],
      ["×3", range(0, 1), integer(3), range(1, 2)],
      ["*3", range(0, 1), integer(3), range(1, 2)],
      ["+3", range(0, 1), integer(3), range(1, 2)],
      ["·3", range(0, 1), integer(3), range(1, 2)],
      ["÷3", range(0, 1), integer(3), range(1, 2)],
    ],
  )(
    "in %s, an operator is missing an operand",
    (text, issueRange, fragment, fragmentRange) => {
      const { result, issues, fragments } = parsed(text);
      expect(result).toBeUndefined();
      expect(issues).toEqual([{ kind: "missingOperand", range: issueRange }]);
      expect(fragments).toEqual([{ result: fragment, range: fragmentRange }]);
    },
  );

  test("an operand missing between two operators is reported once", () => {
    const { issues, fragments } = parsed("2+×3");
    expect(issues).toEqual([{ kind: "missingOperand", range: range(2, 3) }]);
    expect(fragments).toEqual([
      { result: integer(2), range: range(0, 1) },
      { result: integer(3), range: range(3, 4) },
    ]);
  });

  test("beads nothing parses are unexpected, between fragments", () => {
    const { issues, fragments } = parsed("2+3@x−1");
    expect(issues).toEqual([{ kind: "unexpected", range: range(3, 4) }]);
    expect(fragments).toEqual([
      { result: add(integer(2), integer(3)), range: range(0, 3) },
      { result: subtract(symbol("x"), integer(1)), range: range(4, 7) },
    ]);
  });

  test.each([
    ["sum", bead(sum)],
    ["integral", bead(integral)],
    ["limit", bead(limit)],
    ["piecewise", bead(piecewise, { separator: "," })],
  ])("a %s bead is unsupported", (_, unsupported) => {
    const { result, issues, fragments } = parsedStrand([unsupported]);
    expect(result).toBeUndefined();
    expect(issues).toEqual([{ kind: "unsupported", range: range(0, 1) }]);
    expect(fragments).toEqual([]);
  });

  test("an unsupported-bead parselet makes only its own bead types unsupported", () => {
    const parselets = [defineUnsupportedBeadParselet(sum)];
    expect(parseStructs([bead(sum)], parselets, {}).issues).toEqual([
      { kind: "unsupported", range: range(0, 1) },
    ]);
    expect(parseStructs([bead(integral)], parselets, {}).issues).toEqual([
      { kind: "unexpected", range: range(0, 1) },
    ]);
  });

  test("one bad bead doesn't hide the fragments after it", () => {
    const { issues, fragments } = parsedStrand([
      ...chars("1+"),
      bead(sum),
      ...chars("x×2"),
    ]);
    expect(issues).toEqual([{ kind: "unsupported", range: range(2, 3) }]);
    expect(fragments).toEqual([
      { result: integer(1), range: range(0, 1) },
      { result: multiply.times(symbol("x"), integer(2)), range: range(3, 6) },
    ]);
  });
});
