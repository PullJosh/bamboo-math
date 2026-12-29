import { defineLeafParselet } from "@bamboo-math/parse";
import {
  bead,
  chars,
  defineBeadType,
  row,
  rowArray,
  slot,
  type Strand,
} from "@bamboo-math/strands";
import {
  defaultLatex,
  defineLatexPiece,
  isAwaitedCloser,
  isCommand,
  latex,
  parseArgument,
  parseEnvironment,
  parseOptionalArgument,
} from "@bamboo-math/latex";
import { expect, test } from "vitest";

// The outside-in tests of LaTeX's extension point (root ADR 0004): pieces of
// an author's own, written importing only from the packages' entries.

const serialize = {
  plainText: () => ({ text: "", closed: true }),
  latex: () => "",
};

const overline = defineBeadType({
  name: "overline",
  layout: row(slot("body")),
  serialize,
});

const overlineLatex = defineLatexPiece("overline", () => ({
  parselets: [
    defineLeafParselet({
      parse(reader) {
        if (!reader.consume(isCommand("overline"))) return undefined;
        const body = parseArgument(reader);
        return body && [bead(overline, {}, { body })];
      },
    }),
  ],
  writers: { overline: (_, write) => ["\\overline{", write("body"), "}"] },
}));

const over = (text: string) => bead(overline, {}, { body: chars(text) });

test("a piece adds a bead type, inside and beside the built-in ones", () => {
  const format = latex([defaultLatex(), overlineLatex()]);
  const { result } = format.read("\\overline{x+1}");
  expect(result).toEqual([over("x+1")]);
  expect(format.write(result!)).toEqual({
    result: "\\overline{x+1}",
    issues: [],
  });
  expect(format.read("\\sqrt[\\overline3]{2}").result).toMatchObject([
    { type: "radical", slots: { index: [over("3")] } },
  ]);
});

test("without it, the command is unsupported and the bead is unwritten", () => {
  expect(latex().read("\\overline{x}").issues[0]?.kind).toBe("unsupported");
  expect(latex().write([over("x")])).toMatchObject({
    result: "{x}",
    issues: [{ kind: "unwritten", beadType: "overline" }],
  });
});

test("a piece can read an optional argument and an environment", () => {
  const aligned = defineBeadType({
    name: "aligned",
    layout: rowArray("lines", slot("line")),
    serialize,
  });
  const alignedLatex = defineLatexPiece("aligned", () => ({
    parselets: [
      defineLeafParselet({
        parse(reader) {
          const rows = parseEnvironment(reader, ["align", "aligned"]);
          const lines = rows?.map((cells) => ({ line: cells.flat() }));
          return lines && [bead(aligned, {}, { lines })];
        },
      }),
      defineLeafParselet({
        parse(reader) {
          if (!reader.consume(isCommand("xrightarrow"))) return undefined;
          const below = parseOptionalArgument(reader);
          const above = below !== undefined && parseArgument(reader);
          return above ? [...(below ?? []), ...above] : undefined;
        },
      }),
    ],
  }));
  const format = latex([defaultLatex(), alignedLatex()]);
  expect(
    format.read("\\begin{align}x&=1\\\\y\\end{align}").result,
  ).toMatchObject([
    {
      type: "aligned",
      slots: { lines: [{ line: chars("x=1") }, { line: chars("y") }] },
    },
  ]);
  expect(format.read("\\xrightarrow[a]{b}").result).toEqual(chars("ab"));
  expect(format.read("\\begin{gather}x\\end{gather}").issues[0]?.kind).toBe(
    "unsupported",
  );
});

test("a piece of its own can take the place of the built-in symbols", () => {
  const upper = defineLatexPiece("upper", () => ({
    parselets: [
      defineLeafParselet({
        parse(reader): Strand | undefined {
          const next = reader.peek();
          if (next?.kind !== "char" || isAwaitedCloser(reader)) {
            return undefined;
          }
          if ("{}^_&".includes(next.value)) return undefined;
          reader.consume();
          return chars(next.value.toUpperCase());
        },
      }),
    ],
  }));
  const format = latex([defaultLatex({ symbols: false }), upper()]);
  expect(format.read("\\sqrt[n]{x}]").result).toMatchObject([
    { slots: { index: chars("N"), radicand: chars("X") } },
    ...chars("]"),
  ]);
});
