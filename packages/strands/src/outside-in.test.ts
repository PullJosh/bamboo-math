import { describe, expect, test } from "vitest";
import { defineInfixParselet, defineLeafParselet } from "@math-libraries/parse";
import { add, apply, integer, multiply, symbol } from "@math-libraries/structs";
import {
  bead,
  bindingPowers,
  char,
  chars,
  col,
  defaultGrammar,
  defineBeadType,
  defineGrammarPiece,
  isBead,
  isChar,
  parseSlot,
  parseStructs,
  resolveGrammar,
  row,
  serializeLatex,
  serializePlainText,
  slot,
  strandAt,
  type Strand,
  type StructsParselet,
} from "@math-libraries/strands";

// The outside-in tests of strands' extension points (root ADR 0004): a bead
// type and a grammar piece of an author's own, written importing only from
// the package's entry, and run beside the built-ins.

/**
 * AI-GENERATED DESCRIPTION: A binomial coefficient: `n` over `k` in
 * parentheses, read top first.
 */
const binomial = defineBeadType({
  name: "binomial",
  layout: row(col(slot("n"), slot("k"))),
  serialize: {
    plainText: (_, write) => ({
      text: `C(${write({ slot: "n" }).text}, ${write({ slot: "k" }).text})`,
      closed: true,
    }),
    latex: (_, write) =>
      `\\binom{${write({ slot: "n" })}}{${write({ slot: "k" })}}`,
  },
});

/**
 * AI-GENERATED DESCRIPTION: A binomial bead is `binomial(n, k)`.
 */
const binomialParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const taken = reader.consume(isBead(binomial));
    if (taken === undefined) return undefined;
    const n = parseSlot(reader, taken, { slot: "n" });
    const k = parseSlot(reader, taken, { slot: "k" });
    return n && k && apply("binomial", [n, k]);
  },
});

/**
 * AI-GENERATED DESCRIPTION: `%` between sums and products: `mod(left, right)`.
 */
const modParselet: StructsParselet = defineInfixParselet({
  bindingPower: (bindingPowers.sum + bindingPowers.product) / 2,
  associativity: "left",
  operator: isChar("%"),
  parse(reader, left) {
    const right = reader.parseRight();
    return right && apply("mod", [left, right]);
  },
});

const combinatorics = defineGrammarPiece("combinatorics", () => ({
  beadTypes: ["binomial"],
  parselets: [binomialParselet, modParselet],
}));

/**
 * AI-GENERATED DESCRIPTION: The binomial bead for `n` over `k`, each written as
 * chars.
 */
const binomialOf = (n: string, k: string) =>
  bead(binomial, {}, { n: chars(n), k: chars(k) });

describe("a bead type of an author's own", () => {
  const strand: Strand = [...chars("2"), binomialOf("n", "3")];

  test("has the slots its layout names", () => {
    expect(strandAt(strand, [{ bead: 1, slot: "k" }])).toEqual(chars("3"));
  });

  test("is written with its own serializers", () => {
    expect(serializePlainText(strand, [char, binomial])).toBe("2 C(n, 3)");
    expect(serializeLatex(strand, [char, binomial])).toBe("2\\binom{n}{3}");
  });

  test("is unsupported until a grammar piece claims it", () => {
    const { parselets } = resolveGrammar([defaultGrammar()]);
    const parsed = parseStructs(strand, parselets, {});
    expect(parsed.result).toBeUndefined();
    expect(parsed.issues).toEqual([
      expect.objectContaining({ kind: "unsupported", beadType: "binomial" }),
    ]);
  });
});

describe("a grammar piece of an author's own", () => {
  const { parselets, beadTypes } = resolveGrammar([
    defaultGrammar(),
    combinatorics(),
  ]);

  test("claims its bead types", () => {
    expect(beadTypes).toContain("binomial");
  });

  test.each([
    [
      "reads its bead with the slots parsed by the whole grammar",
      [...chars("2"), binomialOf("n+1", "2")],
      multiply.implicit(
        integer(2),
        apply("binomial", [add(symbol("n"), integer(1)), integer(2)]),
      ),
    ],
    [
      "places its operator between the built-ins' levels",
      chars("1+7%3×2"),
      add(
        integer(1),
        apply("mod", [integer(7), multiply.times(integer(3), integer(2))]),
      ),
    ],
  ])("%s", (_, strand, expected) => {
    expect(parseStructs(strand, parselets, {}).result).toEqual(expected);
  });

  test("reports an operator of its own with nothing on its left", () => {
    expect(parseStructs(chars("%3"), parselets, {}).issues).toEqual([
      {
        kind: "missingOperand",
        range: { start: { path: [], gap: 0 }, end: { path: [], gap: 1 } },
      },
    ]);
  });
});

describe("a piece of an author's own in place of a built-in one", () => {
  // Operators that know only `+`, read as `plus(left, right)`.
  const myOperators = defineGrammarPiece("myOperators", () => ({
    parselets: [
      defineInfixParselet({
        bindingPower: bindingPowers.sum,
        associativity: "left",
        operator: isChar("+"),
        parse(reader, left) {
          const right = reader.parseRight();
          return right && apply("plus", [left, right]);
        },
      }) satisfies StructsParselet,
    ],
  }));
  const { parselets } = resolveGrammar([
    defaultGrammar({ operators: false }),
    myOperators(),
  ]);

  test("reads what it knows its own way", () => {
    expect(parseStructs(chars("1+2"), parselets, {}).result).toEqual(
      apply("plus", [integer(1), integer(2)]),
    );
  });

  test("leaves out what only the built-in piece knew", () => {
    expect(parseStructs(chars("2×3"), parselets, {}).result).toBeUndefined();
  });
});
