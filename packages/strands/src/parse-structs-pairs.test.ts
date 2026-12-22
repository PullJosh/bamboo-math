import { definePrefixParselet } from "@bamboo-math/parse";
import { apply } from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import {
  bead,
  chars,
  defaultGrammar,
  defineGrammarPiece,
  definePairParselet,
  fraction,
  isChar,
  parseStructs,
  resolveGrammar,
  subsup,
  sum,
  type Bead,
  type GrammarPiece,
  type Strand,
} from "./index.js";

// Which brackets go together, wherever they are and whether or not the
// contents parse (parse ADR 0004).

/** A strand from text, where `½` is a fraction and `▢` one with no bottom. */
const strand = (text: string): Strand =>
  [...text].flatMap((c): Bead[] => {
    if (c === "½" || c === "▢") {
      const denominator = chars(c === "½" ? "2" : "");
      return [bead(fraction, {}, { numerator: chars("1"), denominator })];
    }
    return chars(c);
  });

const pairsIn = (contents: Strand, extra: GrammarPiece[] = []) => {
  const { parselets } = resolveGrammar([defaultGrammar(), ...extra]);
  return parseStructs(contents, parselets, {
    functions: [{ name: "sin", parenthesesRequired: false }],
  }).pairs;
};

/** The text with a digit under each paired bracket, the same for partners. */
const drawn = (text: string, extra?: GrammarPiece[]) => {
  const marks = [...text].map(() => " ");
  pairsIn(strand(text), extra)
    .filter(({ path }) => path.length === 0)
    .sort((a, b) => a.open - b.open)
    .forEach(({ open, close }, i) => {
      marks[open] = marks[close] = String(i + 1);
    });
  return marks.join("").trimEnd();
};

describe("brackets that pair", () => {
  test.each([
    // What parses.
    ["(x)", "1 1"],
    ["((x))", "12 21"],
    ["[0,1)", "1   1"],
    ["(a,b)", "1   1"],
    ["{1,2}", "1   1"],
    ["{}", "11"],
    ["sin(x)", "   1 1"],
    ["|x|", "1 1"],
    ["|a|b|c|", "1 1 2 2"],
    ["||x|−|y||", "12 2 3 31"],
    // What doesn't, yet.
    ["(1+)", "1  1"],
    ["(½,)", "1  1"],
    ["(×½)", "1  1"],
    ["(▢)", "1 1"],
    ["()", "11"],
    ["sin(▢)", "   1 1"],
    ["sin()", "   11"],
    ["{▢}", "1 1"],
    ["[0,▢)", "1   1"],
    ["[½)", "1 1"],
    ["(½]", "1 1"],
    ["|▢|", "1 1"],
    ["|x+|", "1  1"],
    ["|▢+|x||", "1  2 21"],
    ["((½)+(▢))", "12 2 3 31"],
    ["(1+(2+)×)", "1  2  2 1"],
    ["(+)(x)", "1 12 2"],
    ["1+)+(2)", "    1 1"],
    // Brackets with no partner.
    ["(1", ""],
    ["1)", ""],
    ["((1)", " 1 1"],
    ["((▢)", " 1 1"],
    ["(1))", "1 1"],
    ["{▢)", ""],
    ["|x", ""],
  ])("%s", (text, want) => {
    expect(drawn(text)).toBe(want);
  });

  test("in a slot, whether or not the other slots parse", () => {
    const contents = [
      bead(
        fraction,
        {},
        { numerator: chars(""), denominator: chars("+(x)(1+)") },
      ),
    ];
    const path = [{ bead: 0, slot: "denominator" }];
    expect(pairsIn(contents)).toEqual([
      { path, open: 1, close: 3 },
      { path, open: 4, close: 7 },
    ]);
  });

  test("in a bead the grammar doesn't know, however deep", () => {
    const inside = bead(subsup, {}, { sup: chars("(x)") });
    const contents = [bead(sum, {}, { lower: [...chars("("), inside] })];
    expect(pairsIn(contents)).toEqual([
      {
        path: [
          { bead: 0, slot: "lower" },
          { bead: 1, slot: "sup" },
        ],
        open: 0,
        close: 2,
      },
    ]);
  });

  test("come innermost first", () => {
    expect(pairsIn(chars("((x))")).map(({ open }) => open)).toEqual([1, 0]);
  });

  test("many, nested deep around something that doesn't parse, are found quickly", () => {
    const depth = 40;
    const nested = (open: number, close: number) =>
      strand(`${"(".repeat(open)}▢${")".repeat(close)}`);
    expect(pairsIn(nested(depth, depth))).toHaveLength(depth);
    expect(pairsIn(nested(depth, depth / 2))).toHaveLength(depth / 2);
    expect(pairsIn(nested(depth, 0))).toHaveLength(0);
  });
});

describe("definePairParselet", () => {
  const floor = defineGrammarPiece("test/floor", () => ({
    parselets: [
      definePairParselet({
        open: "⌊",
        close: "⌋",
        build: (inner) => apply("floor", [inner]),
      }),
    ],
  }))();

  test("makes a pair mean something", () => {
    const { parselets } = resolveGrammar([defaultGrammar(), floor]);
    const parsed = parseStructs(chars("⌊x⌋+1"), parselets, {});
    expect(parsed.result).toMatchObject({ kind: "apply" });
    expect(parsed.nodes().map(({ own }) => own.runs.length)).toContain(2);
  });

  test.each([
    ["⌊x⌋", "1 1"],
    ["⌊▢⌋", "1 1"],
    ["(⌊x+⌋)", "12  21"],
    ["⌊(x⌋", "1  1"],
    ["⌊⌋", "11"],
  ])("pairs its brackets in %s", (text, want) => {
    expect(drawn(text, [floor])).toBe(want);
  });

  test("tells build which brackets are written, which can decline", () => {
    const intervals = defineGrammarPiece("test/intervals", () => ({
      parselets: [
        definePairParselet({
          open: ["⟦", "⦅"],
          close: ["⟧", "⦆"],
          build: (inner, { open, close, decline }) =>
            inner.kind === "tuple"
              ? apply(`${open}${close}`, [inner])
              : decline("notAnInterval"),
        }),
      ],
    }))();
    const { parselets } = resolveGrammar([defaultGrammar(), intervals]);
    const parsed = parseStructs(chars("⟦0,1⦆"), parselets, {});
    expect(JSON.stringify(parsed.result)).toContain("⟦⦆");
    const declined = parseStructs(chars("⟦0⦆"), parselets, {});
    expect(declined.issues[0]?.kind).toBe("notAnInterval");
    expect(declined.pairs).toHaveLength(1);
  });

  test("a parselet of any kind can report a pair", () => {
    const between = defineGrammarPiece("test/between", () => ({
      parselets: [
        definePrefixParselet({
          bindingPower: 1,
          parse(reader) {
            const start = reader.gap;
            if (!reader.consume(isChar("‹"))) return undefined;
            if (reader.skipTo(isChar("›"))) reader.givePair(start, reader.gap);
            return undefined;
          },
        }),
      ],
    }))();
    expect(drawn("‹(x)+›", [between])).toBe("12 2 1");
  });
});
