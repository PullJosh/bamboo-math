import { defineInfixParselet } from "@bamboo-math/parse";
import {
  bead,
  bindingPowers,
  char,
  chars,
  defaultGrammar,
  defineGrammarPiece,
  definePairParselet,
  fraction,
  integral,
  isChar,
  limit,
  radical,
  resolveGrammar,
  subsup,
  sum,
  type GrammarPiece,
  type Strand,
  type StructsParselet,
} from "@bamboo-math/strands";
import { apply } from "@bamboo-math/structs";
import { describe, expect, test } from "vitest";
import {
  createState,
  defaults,
  defineBead,
  definePlugin,
  h,
  handleKeyPress,
  resolvePlugins,
  type BeadRole,
  type PluginList,
} from "../../index.js";

// What `/` takes into the numerator (input ADR 0042), with the built-ins and
// with an author's own operators, brackets and beads.

interface Setup {
  plugins?: PluginList;
  /** The grammar pieces, or `null` for an input that doesn't parse. */
  grammar?: readonly GrammarPiece[] | null;
}

/** Presses `/` with the caret at `gap`, and returns the new contents. */
function slash(
  strand: Strand,
  { plugins = [defaults()], grammar = [defaultGrammar()] }: Setup = {},
  gap = strand.length,
): Strand {
  const at = { path: [], gap };
  const config = {
    ...resolvePlugins(plugins),
    ...(grammar && { grammar: resolveGrammar(grammar) }),
  };
  const state = { ...createState(strand), selection: { anchor: at, head: at } };
  return handleKeyPress(state, { key: "/" }, config, { platform: "other" })!
    .state.root;
}

const over = (numerator: Strand) =>
  bead(fraction, {}, { numerator, denominator: [] });

/** What's left before the fraction, and its numerator, both as text. */
type Case = [before: string, numerator: string];

const cases: Case[] = [
  // Terms and factors.
  ["", "2x"],
  ["a+", "3y"],
  ["y=", "2x"],
  ["2⋅", "3"],
  ["", "sinx"],
  ["", "3!"],
  ["", "3.14"],
  // Relations and operators the default grammar doesn't read.
  ["x∈", "A"],
  ["A∪", "B"],
  ["p⇒", "q"],
  // Pairs of brackets are taken whole.
  ["", "(a+b)(c+d)"],
  ["y=", "2(a+b)"],
  ["", "[0,1]"],
  ["", "[0,1)"],
  ["", "{1,2}"],
  ["1+", "|a+b|"],
  ["", "2|a+b|"],
  ["", "|a|b|c+d|"],
  // … even when what's between them doesn't parse.
  ["", "(a+)"],
  // A bracket that's still open stops it.
  ["(", "ab"],
  ["[", "x"],
  ["{", "x"],
  ["[0,", "1"],
  ["|", "x"],
  ["y+|", "x"],
  ["(|", "x"],
  // Brackets with no partner.
  ["", "x)"],
];

describe("what / takes into the numerator", () => {
  test.each(cases)("after %s it takes %s", (before, numerator) => {
    expect(slash(chars(before + numerator))).toEqual([
      ...chars(before),
      over(chars(numerator)),
    ]);
  });

  const limits = { upper: chars("5"), lower: chars("n=1") };
  test.each([
    ["∑", bead(sum, {}, limits)],
    ["∫", bead(integral, {}, { upper: null, lower: null })],
    ["lim", bead(limit, {}, { upper: null, lower: chars("x→0") })],
  ])("%s stays before the fraction", (_name, sign) => {
    expect(slash([sign, ...chars("1")])).toEqual([sign, over(chars("1"))]);
    expect(slash([...chars("2"), sign])).toEqual([
      ...chars("2"),
      sign,
      over([]),
    ]);
  });

  test("a root and a script are taken with what they're beside", () => {
    const term = [
      ...chars("2x"),
      bead(subsup, {}, { sup: chars("2") }),
      bead(radical, {}, { radicand: chars("a+b") }),
    ];
    expect(slash([...chars("1+"), ...term])).toEqual([
      ...chars("1+"),
      over(term),
    ]);
  });

  test("inside a closed pair, it stops at the opening bracket", () => {
    expect(slash(chars("(ab)"), {}, 3)).toEqual([
      ...chars("("),
      over(chars("ab")),
      ...chars(")"),
    ]);
    expect(slash(chars("|ab|"), {}, 3)).toEqual([
      ...chars("|"),
      over(chars("ab")),
      ...chars("|"),
    ]);
  });

  test.each<Case>([
    ["a+", "3y"],
    ["2=", "(a+b)"],
    ["", "[0,(1+2)]"],
    ["[0,", "1"],
  ])("without a grammar, after %s it takes %s", (before, numerator) => {
    expect(slash(chars(before + numerator), { grammar: null })).toEqual([
      ...chars(before),
      over(chars(numerator)),
    ]);
  });
});

describe("an author's own math", () => {
  /** An infix operator written `written`, holding its operands at `power`. */
  const infix = (written: string, bindingPower: number) =>
    defineGrammarPiece("acme/infix", () => ({
      parselets: [
        defineInfixParselet({
          bindingPower,
          associativity: "left",
          operator: isChar(written),
          parse(reader, left) {
            const right = reader.parseRight();
            return right && apply("acme", [left, right]);
          },
        }) as StructsParselet,
      ],
    }))();

  test("an operator in the grammar stops it, with nothing else to declare", () => {
    const strand = chars("a%b");
    expect(slash(strand)).toEqual([over(strand)]);
    expect(
      slash(strand, {
        grammar: [defaultGrammar(), infix("%", bindingPowers.product)],
      }),
    ).toEqual([...chars("a%"), over(chars("b"))]);
  });

  test("an operator that binds tighter than a product doesn't, whatever its role", () => {
    const strand = chars("a∘b");
    expect(slash(strand)).toEqual([...chars("a∘"), over(chars("b"))]);
    expect(
      slash(strand, {
        grammar: [defaultGrammar(), infix("∘", bindingPowers.script)],
      }),
    ).toEqual([over(strand)]);
  });

  test("brackets in the grammar are taken whole", () => {
    const ceilings = defineGrammarPiece("acme/brackets", () => ({
      parselets: [
        definePairParselet({
          open: "⟦",
          close: "⟧",
          build: (inner) => apply("acme", [inner]),
        }),
      ],
    }));
    const grammar = [defaultGrammar(), ceilings()];
    expect(slash(chars("1+⟦a+b⟧"), { grammar })).toEqual([
      ...chars("1+"),
      over(chars("⟦a+b⟧")),
    ]);
    expect(slash(chars("1+⟦a"), { grammar })).toEqual([
      ...chars("1+⟦"),
      over(chars("a")),
    ]);
  });

  test.each<[BeadRole | undefined, boolean]>([
    ["operator", true],
    ["operand", false],
    [undefined, false],
  ])("a bead with the role %s stops it: %s", (role, stops) => {
    const sign = defineBead({
      name: "acme/product",
      serialize: {
        plainText: () => ({ text: "prod", closed: true }),
        latex: () => "\\prod",
      },
      render: () => h("span", "∏"),
      read: { name: "product" },
      ...(role && { role }),
    });
    const products = definePlugin("acme/products", () => ({ beads: [sign] }));
    const strand = [bead(sign), ...chars("n")];
    expect(slash(strand, { plugins: [defaults(), products()] })).toEqual(
      stops ? [bead(sign), over(chars("n"))] : [over(strand)],
    );
  });

  test("a numeratorRule is given the default, to change it only in places", () => {
    // Takes no more than the `x` of `sin x`.
    const plugins = [
      defaults({
        fractions: {
          numeratorRule: (strand, gap, start) =>
            strand[start]?.properties.value === "s" ? gap - 1 : start,
        },
      }),
    ];
    expect(slash(chars("1+sinx"), { plugins })).toEqual([
      ...chars("1+sin"),
      over(chars("x")),
    ]);
    expect(slash(chars("1+2x"), { plugins })).toEqual([
      ...chars("1+"),
      over(chars("2x")),
    ]);
  });
});

// A new built-in bead type fails this until someone decides its role.
test("every built-in bead type's role", () => {
  const { beadTypes } = resolvePlugins([defaults()]);
  const plus = bead(char, { value: "+" });
  expect(
    Object.fromEntries(
      beadTypes.map(({ name, role }) => [
        name,
        typeof role === "function" ? `+ is an ${role(plus)}` : role,
      ]),
    ),
  ).toStrictEqual({
    char: "+ is an operator",
    fraction: undefined,
    subsup: undefined,
    radical: undefined,
    sum: "operator",
    product: "operator",
    integral: "operator",
    limit: "operator",
    matrix: undefined,
    system: undefined,
    piecewise: undefined,
  });
});
