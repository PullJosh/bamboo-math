import { defineInfixParselet } from "@math-libraries/parse";
import {
  add,
  apply,
  constants,
  divide,
  equals,
  grouped,
  integer,
  multiply,
  negate,
  nodeAt,
  power,
  sqrt,
  symbol,
  toDebugString,
  tuple,
  validate,
  withStyle,
  type Node,
} from "@math-libraries/structs";
import { describe, expect, test } from "vitest";
import {
  bead,
  bindingPowers,
  chars,
  defaultGrammar,
  defineGrammarPiece,
  isChar,
  parseStructs,
  resolveGrammar,
  subsup,
  writeStrand,
  type Strand,
  type StructsParselet,
  type StructsWriter,
} from "./index.js";
import { parse, text, write, written } from "./fixtures/written.js";

// The writing core: the order writers are tried in, brackets, and what comes
// back for a part no writer writes. How each construct is written is tested
// beside its writer, in `syntax/<construct>/write.test.ts`.

const x = symbol("x");
const a = symbol("a");
const pi = constants.pi;
// An operator no built-in writer writes.
const unwritable = apply("mod", [x, 2]);

describe("writeStrand", () => {
  test.each<[string, Strand]>([
    ["x+1", chars("x+1")],
    ["2(x+1)", chars("2(x+1)")],
    ["x−(a+1)", chars("x−(a+1)")],
    ["−2x", chars("−2x")],
    ["(x+1)²", [...chars("(x+1)"), bead(subsup, {}, { sup: chars("2") })]],
    ["sin(x)", chars("sin(x)")],
    ["|x−1|", chars("|x−1|")],
  ])("reads back as what it was written from: %s", (_, typed) => {
    const node = parse(typed);
    const back = parse(write(node).result);
    expect(validate(node)).toEqual([]);
    expect(validate(back)).toEqual([]);
    expect(equals(back, node), toDebugString(back)).toBe(true);
  });

  // The spellings compute's `evaluateExact` writes exact numbers in.
  test.each<[string, Node]>([
    ["−π/2", negate(divide(pi, 2))],
    ["2√2", multiply(2, sqrt(integer(2)))],
    ["√2/2", divide(sqrt(integer(2)), 2)],
    ["1 + √2", add(1, sqrt(integer(2)))],
    ["−1 − 2√3/9", add(-1, negate(divide(multiply(2, sqrt(integer(3))), 9)))],
    ["π√2/4", divide(multiply(pi, sqrt(integer(2))), 4)],
    ["3/(2π)", divide(3, multiply(2, pi))],
    ["π²/4", divide(power(pi, integer(2)), 4)],
    ["2 + √3 + π", add(2, sqrt(integer(3)), pi)],
    ["−3π/2", negate(divide(multiply(3, pi), 2))],
  ])("writes the exact number %s so it reads back equal", (_, node) => {
    const back = parse(write(node).result);
    expect(validate(node)).toEqual([]);
    expect(equals(back, node), toDebugString(back)).toBe(true);
  });

  test.each<[string, Node]>([
    ["curly grouping", multiply(2, grouped(add(x, 1), "curly"))],
    [
      "a tuple in curly brackets",
      withStyle(tuple(1, x), { brackets: "curly" }),
    ],
  ])("writes %s so it reads back as the same value", (_, node) => {
    const back = parse(write(node).result);
    expect(equals(back, node), toDebugString(back)).toBe(true);
  });

  test.each<[string, Strand]>([
    ["((x))", chars("((x))")],
    ["2[(x+1)]", chars("2[(x+1)]")],
    ["([x])²", [...chars("([x])"), bead(subsup, {}, { sup: chars("2") })]],
  ])("writes back every pair of brackets in %s", (_, typed) => {
    expect(written(parse(typed))).toBe(text(typed));
  });

  test.each<[string, Node, string]>([
    ["added where binding needs them", multiply(2, add(x, 1)), "2(x+1)"],
    ["not added where none are needed", add(multiply(2, x), 1), "2x+1"],
    [
      "not added inside recorded brackets",
      multiply(2, grouped(add(x, 1), "square")),
      "2[x+1]",
    ],
    ["recorded though none are needed", add(grouped(x), 1), "(x)+1"],
  ])("brackets: %s", (_, node, expected) => {
    expect(written(node)).toBe(expected);
  });

  test("a part no writer writes is left out, with an issue at its path", () => {
    const node = add(x, multiply(2, unwritable));
    const { result, issues } = write(node);
    // The product's dot stays, before where the missing factor was.
    expect(text(result)).toBe("x+2·");
    expect(issues).toEqual([
      {
        kind: "unwritable",
        path: ["args", 1, "args", 1],
        node: unwritable,
      },
    ]);
    expect(nodeAt(node, issues[0]!.path)).toBe(unwritable);
  });

  test("a whole struct no writer writes is an empty strand", () => {
    expect(write(unwritable)).toEqual({
      result: [],
      issues: [{ kind: "unwritable", path: [], node: unwritable }],
    });
  });

  test("with no writers, nothing is written", () => {
    expect(writeStrand(x, [], {}).issues).toHaveLength(1);
  });

  test("a writer that declines takes back the issues its children added", () => {
    // Writes a part no writer writes, then declines, so the next writer is
    // tried.
    const tryingWriter: StructsWriter = {
      write: (node, w) => {
        if (node.kind === "apply" && node.operator === "add") {
          w.slot(unwritable);
        }
        return undefined;
      },
    };
    const { writers } = resolveGrammar([defaultGrammar()]);
    const { result, issues } = writeStrand(
      add(x, 1),
      [tryingWriter, ...writers],
      {},
    );
    expect(text(result)).toBe("x+1");
    expect(issues).toEqual([]);
  });

  test("a later grammar piece's writer is tried first", () => {
    const shouting = defineGrammarPiece("shouting", () => ({
      writers: [
        {
          write: (node) =>
            node.kind === "symbol" ? chars(node.name.toUpperCase()) : undefined,
        },
      ],
    }));
    const { writers } = resolveGrammar([defaultGrammar(), shouting()]);
    expect(text(writeStrand(add(x, a), writers, {}).result)).toBe("X+A");
  });

  // An extension built only from the package's entry (root ADR 0004): a
  // grammar piece that reads and writes `%` as an operator between sums and
  // products.
  test("a grammar piece of an author's own writes what it parses", () => {
    const modPower = (bindingPowers.sum + bindingPowers.product) / 2;
    const modParselet: StructsParselet = defineInfixParselet({
      bindingPower: modPower,
      associativity: "left",
      operator: isChar("%"),
      parse(reader, left) {
        const right = reader.parseRight();
        return right && apply("mod", [left, right]);
      },
    });
    const modWriter: StructsWriter = {
      bindingPower: modPower,
      write: (node, w) =>
        node.kind === "apply" && node.operator === "mod"
          ? [
              ...w.inline(node.args[0]!, modPower),
              ...chars("%"),
              ...w.inline(node.args[1]!, modPower + 1),
            ]
          : undefined,
    };
    const mod = defineGrammarPiece("mod", () => ({
      parselets: [modParselet],
      writers: [modWriter],
    }));
    const grammar = resolveGrammar([defaultGrammar(), mod()]);
    const writeMod = (node: Node) => {
      const { result, issues } = writeStrand(node, grammar.writers, {});
      expect(issues).toEqual([]);
      return result;
    };

    const node = add(apply("mod", [multiply(2, x), 3]), 1);
    expect(text(writeMod(node))).toBe("2x%3+1");
    // The core brackets a sum inside, from the binding powers.
    const ofSum = apply("mod", [add(x, 1), 3]);
    expect(text(writeMod(ofSum))).toBe("(x+1)%3");
    // And it reads back.
    const back = parseStructs(writeMod(ofSum), grammar.parselets, {}).result!;
    expect(equals(back, ofSum), toDebugString(back)).toBe(true);
  });
});
