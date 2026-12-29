import { defineLeafParselet } from "@bamboo-math/parse";
import {
  bead,
  chars,
  col,
  defineBeadType,
  fraction,
  row,
  slot,
  subsup,
  type Strand,
} from "@bamboo-math/strands";
import {
  defaultPlainText,
  definePlainTextPiece,
  definePlainTextWriter,
  grouped,
  isWord,
  parseArguments,
  parseOperand,
  plainText,
} from "@bamboo-math/plain-text";
import { expect, test } from "vitest";

// The outside-in tests of plain text's extension point (root ADR 0004): pieces
// of an author's own, written importing only from the packages' entries.

const serialize = {
  plainText: () => ({ text: "", closed: true }),
  latex: () => "",
};

const overline = defineBeadType({
  name: "overline",
  layout: row(slot("body")),
  serialize,
});

const overlinePlainText = definePlainTextPiece(
  "overline",
  ({ place = "alone" }: { place?: "alone" | "anywhere" } = {}) => ({
    parselets: [
      defineLeafParselet({
        parse(reader) {
          if (!reader.consume(isWord("bar"))) return undefined;
          const body = parseOperand(reader);
          return body && [bead(overline, {}, { body })];
        },
      }),
    ],
    words: { bar: place },
    writers: {
      overline: (_, write) => ({
        text: `bar(${write("body").text})`,
        closed: true,
      }),
    },
  }),
);

const over = (text: string) => bead(overline, {}, { body: chars(text) });

test("a piece adds a bead type, inside and beside the built-in ones", () => {
  const format = plainText([defaultPlainText(), overlinePlainText()]);
  const beads: Strand = [
    bead(fraction, {}, { numerator: [over("x+1")], denominator: chars("2") }),
    ...chars("+y"),
    over("z"),
  ];
  const text = "bar(x+1)/2+y bar(z)";
  expect(format.write(beads)).toEqual({ result: text, issues: [] });
  expect(format.read(text)).toMatchObject({ result: beads, issues: [] });
  expect(format.read("bar x").result).toEqual([over("x")]);
});

test("a word is found where its piece says", () => {
  const read = (place: "alone" | "anywhere", text: string) =>
    plainText([defaultPlainText(), overlinePlainText({ place })]).read(text)
      .result;
  expect(read("alone", "xbar(y)")).toEqual(chars("xbar(y)"));
  expect(read("anywhere", "xbar(y)")).toEqual([...chars("x"), over("y")]);
  expect(read("alone", "bar")).toEqual(chars("bar"));
});

test("without it, the word is letters and the bead is unwritten", () => {
  expect(plainText().read("bar(x)").result).toEqual(chars("bar(x)"));
  expect(plainText().write([over("x+1"), ...chars("y")])).toMatchObject({
    result: "(x+1)y",
    issues: [{ kind: "unwritten", beadType: "overline" }],
  });
});

test("a piece can read arguments, and group its slots where it needs to", () => {
  const binomial = defineBeadType({
    name: "binomial",
    layout: col(slot("top"), slot("bottom")),
    serialize,
  });
  const binomialPlainText = definePlainTextPiece("binomial", () => ({
    parselets: [
      defineLeafParselet({
        parse(reader) {
          if (!reader.consume(isWord("binom"))) return undefined;
          const [top, bottom, ...rest] = parseArguments(reader) ?? [];
          if (!top || !bottom || rest.length > 0) return undefined;
          return [bead(binomial, {}, { top, bottom })];
        },
      }),
    ],
    words: { binom: "anywhere" },
    writers: {
      binomial: definePlainTextWriter(binomial, (_, write) => ({
        text: `binom(${write("top").text},${write("bottom").text})`,
        closed: true,
      })),
      // Takes the place of the built-in writer.
      subsup: definePlainTextWriter(subsup, (_, write) => ({
        text: `**${grouped(write("sup"))}`,
        closed: true,
      })),
    },
  }));
  const format = plainText([defaultPlainText(), binomialPlainText()]);
  const beads = [
    bead(binomial, {}, { top: chars("n+1"), bottom: chars("k") }),
    bead(subsup, {}, { sup: chars("2x") }),
  ];
  expect(format.read("binom(n+1, k)").result).toEqual(beads.slice(0, 1));
  expect(format.read("binom(n)").result).toEqual(chars("binom(n)"));
  expect(format.write(beads).result).toBe("binom(n+1,k)**(2x)");
});

test("leaving a piece out leaves its syntax as characters", () => {
  const format = plainText([
    defaultPlainText({ radicals: false, functions: false }),
  ]);
  expect(format.read("sqrt(x)").result).toEqual(chars("sqrt(x)"));
});
