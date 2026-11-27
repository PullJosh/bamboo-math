import { describe, expect, test } from "vitest";
import {
  add,
  apply,
  constants,
  defaultFunctions,
  derivative,
  integer,
  multiply,
  nodeAt,
  subtract,
  symbol,
  visit,
} from "@math-libraries/structs";
import { defineInfixParselet, defineLeafParselet } from "@math-libraries/parse";
import {
  bead,
  defaultGrammar,
  consumeBead,
  defineInfixOperatorParselet,
  defineMissingLeftOperandParselet,
  fraction,
  isChar,
  limit,
  parseStructs,
  productBindingPower,
  resolveGrammar,
  sum,
  sumBindingPower,
  timesParselet,
  type Strand,
  type StructsParselet,
} from "./index.js";
import { bindersGrammar, chars } from "./fixtures/index.js";
import { defaultGrammarParselets } from "./fixtures/default-grammar-parselets.js";

// Beads → structs (#153, #155), through `parseStructs`. Expected structs are
// written by hand from #150's mappings.

const parsed = (text: string) =>
  parseStructs(chars(text), defaultGrammarParselets, {});

/** The range from gap `start` to gap `end` of the root strand. */
const range = (start: number, end: number) => ({
  start: { path: [], gap: start },
  end: { path: [], gap: end },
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
      parseStructs(chars("1+2×3%4"), [...defaultGrammarParselets, mod], {})
        .result,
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
    const parselets = [...defaultGrammarParselets, and];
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
      ...defaultGrammarParselets,
      and,
    ];
    expect(parseStructs(chars("&3"), parselets, {}).issues).toEqual([
      { kind: "missingOperand", range: range(0, 1) },
    ]);
  });

  test("replace a built-in by leaving it out", () => {
    const withoutTimes = defaultGrammarParselets.filter(
      (p) => p !== timesParselet,
    );
    expect(parseStructs(chars("2×3"), withoutTimes, {}).result).toBeUndefined();
  });
});

describe("source ranges", () => {
  test.each<[string, (string | number)[], ReturnType<typeof range>]>([
    ["2+3×4", [], range(0, 5)],
    ["2+3×4", ["args", 0], range(0, 1)],
    ["2+3×4", ["args", 1], range(2, 5)],
    ["2+3×4", ["args", 1, "args", 0], range(2, 3)],
    ["2+3×4", ["args", 1, "args", 1], range(4, 5)],
    ["12−345", ["args", 1], range(2, 6)],
    ["a+b−c", ["args", 2], range(3, 5)],
    ["a+b−c", ["args", 2, "args", 0], range(4, 5)],
    ["a+−b", ["args", 1], range(2, 4)],
    ["a+b±c", ["args", 2], range(3, 5)],
    ["a+b±c", ["args", 2, "args", 0], range(4, 5)],
    ["a+b+c", ["args", 2], range(4, 5)],
  ])("in %s, the node at %j is from %j", (text, path, expected) => {
    expect(parsed(text).rangeAt(path)).toEqual(expected);
  });

  test.each([
    "2+3×4",
    "a−b−c",
    "8÷4÷2",
    "a+b+c",
    "2×3·4",
    "a+−b",
    "3−−2",
    "a±b±c",
  ])("every node in %s has a range", (text) => {
    const { result, rangeAt } = parsed(text);
    const missing: unknown[] = [];
    visit(result!, (_, path) => {
      if (rangeAt(path) === undefined) missing.push(path);
    });
    expect(missing).toEqual([]);
  });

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

  test("a node that appears at two paths has a range at each", () => {
    const { result, rangeAt } = parsed("π+π");
    expect(nodeAt(result!, ["args", 0])).toBe(constants.pi);
    expect(nodeAt(result!, ["args", 1])).toBe(constants.pi);
    expect(rangeAt(["args", 0])).toEqual(range(0, 1));
    expect(rangeAt(["args", 1])).toEqual(range(2, 3));
  });

  test("a node in brackets has the range inside them too", () => {
    const { rangeAt } = parsed("2×(x+1)");
    expect(rangeAt(["args", 1])).toEqual({
      ...range(2, 7),
      inner: range(3, 6),
    });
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

  test("the node found has its range, and the range inside its brackets", () => {
    const found = parsed("2×(x+1)").nodeAround({ path: [], gap: 2 });
    expect(found?.path).toEqual(["args", 1]);
    expect(found?.range).toEqual({ ...range(2, 7), inner: range(3, 6) });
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

describe("every node with where it is", () => {
  test("nodes are listed depth-first in reading order", () => {
    const paths = parsed("2+3×4")
      .nodes()
      .map((n) => n.path);
    expect(paths).toEqual([
      [],
      ["args", 0],
      ["args", 1],
      ["args", 1, "args", 0],
      ["args", 1, "args", 1],
    ]);
  });

  test("each node has its root, path and range", () => {
    const { result, nodes } = parsed("2×(x+1)");
    const bracketed = nodes()[2]!;
    expect(bracketed.root).toBe(result);
    expect(bracketed.path).toEqual(["args", 1]);
    expect(bracketed.node).toBe(nodeAt(result!, ["args", 1]));
    expect(bracketed.range).toEqual({ ...range(2, 7), inner: range(3, 6) });
  });

  test("a kind narrows the nodes to that kind", () => {
    const names = parsed("x+2y−x")
      .nodes("symbol")
      .map((n) => n.node.name);
    expect(names).toEqual(["x", "y", "x"]);
  });

  test("each node's parent is the node it's in", () => {
    const [whole, two, product, three, four] = parsed("2+3×4").nodes();
    expect(whole!.parent).toBeUndefined();
    expect(two!.parent).toBe(whole);
    expect(product!.parent).toBe(whole);
    expect(three!.parent).toBe(product);
    expect(four!.parent).toBe(product);
  });

  test("when the whole doesn't parse, every fragment's nodes are listed", () => {
    const { fragments, nodes } = parsed("2+3@x−1");
    const [first, second] = fragments.map((fragment) => fragment.result);
    expect(nodes().map((n) => [n.root, n.path])).toEqual([
      [first, []],
      [first, ["args", 0]],
      [first, ["args", 1]],
      [second, []],
      [second, ["args", 0]],
      [second, ["args", 1]],
    ]);
  });

  test("nothing is listed when nothing parses", () => {
    expect(parsed("").nodes()).toEqual([]);
  });

  test("a node is found by its path, in the complete result or a fragment's", () => {
    const whole = parsed("2×(x+1)");
    expect(whole.locatedAt(["args", 1])).toBe(whole.nodes()[2]);
    expect(whole.locatedAt(["args", 5])).toBeUndefined();
    const { fragments, locatedAt, nodes } = parsed("2+3@x−1");
    expect(locatedAt(["args", 0], fragments[1]!.result)).toBe(nodes()[4]);
    expect(locatedAt([])).toBeUndefined();
  });
});

describe("what binds a symbol", () => {
  // Lambdas, limits and set-builders are written as `bindersGrammar` says.
  const bindersParselets = resolveGrammar([
    defaultGrammar(),
    bindersGrammar(),
  ]).parselets;
  const context = {
    functions: [...defaultFunctions, { name: "f", parenthesesRequired: true }],
  };
  const parsedWith = (strand: Strand) =>
    parseStructs(strand, bindersParselets, context);

  /**
   * Each symbol's name, with the kind of node that binds it and its index
   * among that node's bound symbols, or nothing more for a free symbol.
   */
  const bindings = (strand: Strand) =>
    parsedWith(strand)
      .nodes("symbol")
      .map((n) => {
        const bound = n.boundBy();
        return bound
          ? [n.node.name, bound.binder.node.kind, bound.index]
          : [n.node.name];
      });

  test("a function definition binds its parameters, where they're bound and where they're used, and leaves its name free", () => {
    expect(bindings(chars("f(x,y)=x+y"))).toEqual([
      ["f"],
      ["x", "relation", 0],
      ["y", "relation", 1],
      ["x", "relation", 0],
      ["y", "relation", 1],
    ]);
  });

  test("the binder is the located node that binds the symbol", () => {
    const { nodes } = parsedWith(chars("f(x)=x"));
    const [definition] = nodes();
    for (const x of nodes("symbol").filter((n) => n.node.name === "x")) {
      expect(x.boundBy()?.binder).toBe(definition);
    }
  });

  test("a symbol outside the binder's body is free, even with a bound symbol's name", () => {
    expect(bindings(chars("f(x)=x+a,x"))).toEqual([
      ["f"],
      ["x", "relation", 0],
      ["x", "relation", 0],
      ["a"],
      ["x"],
    ]);
  });

  test("symbols with no binder are free", () => {
    expect(bindings(chars("x+y"))).toEqual([["x"], ["y"]]);
  });

  test("a lambda binds its parameters", () => {
    expect(bindings(chars("(x,y)↦x+y+z"))).toEqual([
      ["x", "lambda", 0],
      ["y", "lambda", 1],
      ["x", "lambda", 0],
      ["y", "lambda", 1],
      ["z"],
    ]);
  });

  test("the innermost binder of a symbol binds it", () => {
    const { nodes } = parsedWith(chars("(x,y)↦(y↦x+y)"));
    const [outer] = nodes();
    const inner = nodes("lambda")[1];
    expect(
      nodes("symbol")
        .slice(2)
        .map((n) => n.boundBy()),
    ).toEqual([
      { binder: inner, index: 0 },
      { binder: outer, index: 0 },
      { binder: inner, index: 0 },
    ]);
  });

  test("a limit binds its variable", () => {
    expect(
      bindings([bead(limit, {}, { lower: chars("x=0") }), ...chars("x+a")]),
    ).toEqual([["x", "limit", 0], ["x", "limit", 0], ["a"]]);
  });

  test("a set-builder binds its variables", () => {
    expect(bindings(chars("{x:x>a}"))).toEqual([
      ["x", "setBuilder", 0],
      ["x", "setBuilder", 0],
      ["a"],
    ]);
  });
});

describe("a node's own beads and its brackets", () => {
  /** A located node's bead group as plain runs. */
  const runs = (group: { runs: readonly unknown[] }) => [...group.runs];

  /** The node at a structs path in the complete result of the text. */
  const nodeIn = (text: string, path: unknown[]) =>
    parsed(text)
      .nodes()
      .find((n) => JSON.stringify(n.path) === JSON.stringify(path))!;

  test("an operator's own beads are its signs", () => {
    expect(runs(nodeIn("a+b+c", []).own)).toEqual([range(1, 2), range(3, 4)]);
  });

  test("a sign that negates is the negation's, not the sum's", () => {
    const [added, , , negation] = parsed("a+b−c").nodes();
    expect(runs(added!.own)).toEqual([range(1, 2)]);
    expect(runs(negation!.own)).toEqual([range(3, 4)]);
  });

  test("a relation's own bead is its sign, and not its sides' brackets", () => {
    expect(runs(nodeIn("(a+b)=c", []).own)).toEqual([range(5, 6)]);
  });

  test("a bracketed node's own beads are inside its brackets", () => {
    const added = nodeIn("(a+b)=c", ["operands", 0]);
    expect(runs(added.own)).toEqual([range(2, 3)]);
    expect(runs(added.brackets)).toEqual([range(0, 1), range(4, 5)]);
  });

  test("a node without brackets has no brackets", () => {
    expect(runs(nodeIn("(a+b)=c", []).brackets)).toEqual([]);
  });

  test("a symbol's own beads are its own letters", () => {
    expect(runs(nodeIn("(a+b)=c", ["operands", 1]).own)).toEqual([range(6, 7)]);
  });

  test("an implicit product has no own beads", () => {
    expect(runs(nodeIn("2x", []).own)).toEqual([]);
  });

  test("nested brackets are all the node's brackets", () => {
    const x = nodeIn("((x))", []);
    expect(runs(x.own)).toEqual([range(2, 3)]);
    expect(runs(x.brackets)).toEqual([range(0, 2), range(3, 5)]);
  });

  test("brackets around a part are that part's, not the whole's", () => {
    const [whole, , added] = parsed("2(x+1)").nodes();
    expect(runs(whole!.brackets)).toEqual([]);
    expect(runs(whole!.own)).toEqual([]);
    expect(runs(added!.brackets)).toEqual([range(1, 2), range(5, 6)]);
  });

  test("a node in a slot has its own beads in the slot", () => {
    const strand = [
      bead(fraction, {}, { numerator: chars("a+b"), denominator: chars("2") }),
    ];
    const [division, added] = parseStructs(
      strand,
      defaultGrammarParselets,
      {},
    ).nodes();
    const numerator = [{ bead: 0, slot: "numerator" }];
    expect(runs(added!.own)).toEqual([
      { start: { path: numerator, gap: 1 }, end: { path: numerator, gap: 2 } },
    ]);
    expect(runs(division!.own)).toEqual([]);
    expect(runs(division!.brackets)).toEqual([]);
  });

  test("a derivative's own beads are its d's", () => {
    // `dy/dx` as a fraction bead, read by a parselet of the author's.
    const derivativeParselet: StructsParselet = defineLeafParselet({
      parse(reader) {
        const consumed = consumeBead(reader, fraction);
        if (consumed === undefined) return undefined;
        const top = consumed.parseSlot({ slot: "numerator" });
        const bottom = consumed.parseSlot({ slot: "denominator" });
        const factors = (node: typeof top) =>
          node?.kind === "apply" && node.operator === "multiply"
            ? node.args
            : [];
        const [d1, body] = factors(top);
        const [d2, variable] = factors(bottom);
        if (
          d1?.kind !== "symbol" ||
          d1.name !== "d" ||
          d2?.kind !== "symbol" ||
          d2.name !== "d" ||
          body === undefined ||
          variable?.kind !== "symbol"
        ) {
          return undefined;
        }
        return derivative(body, variable);
      },
    });
    const strand = [
      bead(fraction, {}, { numerator: chars("dy"), denominator: chars("dx") }),
    ];
    const { result, nodes } = parseStructs(
      strand,
      [derivativeParselet, ...defaultGrammarParselets],
      {},
    );
    expect(result).toEqual(derivative("y", "x"));
    const numerator = [{ bead: 0, slot: "numerator" }];
    const denominator = [{ bead: 0, slot: "denominator" }];
    expect(runs(nodes()[0]!.own)).toEqual([
      { start: { path: numerator, gap: 0 }, end: { path: numerator, gap: 1 } },
      {
        start: { path: denominator, gap: 0 },
        end: { path: denominator, gap: 1 },
      },
    ]);
  });
});

describe("issues and fragments", () => {
  const parsedStrand = (strand: Strand) =>
    parseStructs(strand, defaultGrammarParselets, {});

  test("a blank input is empty", () => {
    const { result, issues, fragments } = parsed("");
    expect(result).toBeUndefined();
    expect(issues).toEqual([{ kind: "empty", range: range(0, 0) }]);
    expect(fragments).toEqual([]);
  });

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

  test("one bad bead doesn't hide the fragments after it", () => {
    const { issues, fragments } = parsedStrand([
      ...chars("1+"),
      bead(sum),
      ...chars("x×2"),
    ]);
    expect(issues).toEqual([
      { kind: "unsupported", range: range(2, 3), beadType: "sum" },
    ]);
    expect(fragments).toEqual([
      { result: integer(1), range: range(0, 1) },
      { result: multiply.times(symbol("x"), integer(2)), range: range(3, 6) },
    ]);
  });
});
