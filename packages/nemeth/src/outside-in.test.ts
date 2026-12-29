import { take } from "@bamboo-math/braille";
import { defineLeafParselet } from "@bamboo-math/parse";
import {
  bead,
  chars,
  defineBeadType,
  fraction,
  row,
  slot,
  subsup,
  type Strand,
} from "@bamboo-math/strands";
import {
  defaultNemeth,
  defineNemethPiece,
  defineNemethWriter,
  nemeth,
  parseNemethSlot,
} from "@bamboo-math/nemeth";
import { expect, test } from "vitest";

// The outside-in tests of Nemeth's extension point (root ADR 0004): pieces of
// an author's own, written importing only from the packages' entries.

const overline = defineBeadType({
  name: "overline",
  layout: row(slot("body")),
});

const overlineNemeth = defineNemethPiece("overline", () => ({
  parselets: [
    defineLeafParselet({
      parse(reader) {
        if (!take(reader, '"')) return undefined;
        const body = parseNemethSlot(reader);
        if (!take(reader, "<:]")) return undefined;
        return [bead(overline, {}, { body })];
      },
    }),
  ],
  writers: {
    overline: defineNemethWriter(overline, (_, write) => [
      '"',
      ...write("body"),
      "<:]",
    ]),
  },
}));

const over = (text: string) => bead(overline, {}, { body: chars(text) });
const ascii = (format: ReturnType<typeof nemeth>, beads: Strand) =>
  format.otherSpelling!.spell(format.write(beads).result);

test("a piece adds a bead type, inside and beside the built-in ones", () => {
  const format = nemeth([defaultNemeth(), overlineNemeth()]);
  const beads: Strand = [
    bead(fraction, {}, { numerator: [over("x+1")], denominator: chars("2") }),
    ...chars("+y"),
    over("z"),
  ];
  const text = '?"x+1<:]/2#+y"z<:]';
  expect(ascii(format, beads)).toBe(text);
  expect(format.write(beads).issues).toEqual([]);
  expect(format.read(text)).toMatchObject({ result: beads, issues: [] });
});

test("without it, the bead is unwritten", () => {
  expect(nemeth().write([over("x"), ...chars("+y")]).issues).toMatchObject([
    { kind: "unwritten", beadType: "overline" },
  ]);
});

test("a piece of an author's own can write a built-in bead", () => {
  const cubes = defineNemethPiece("cubes", () => ({
    writers: { subsup: defineNemethWriter(subsup, () => ["_c"]) },
  }));
  const format = nemeth([defaultNemeth(), cubes()]);
  expect(
    ascii(format, [...chars("x"), bead(subsup, {}, { sup: chars("3") })]),
  ).toBe("x_c");
});

test("leaving a piece out leaves its cells unread", () => {
  const format = nemeth([defaultNemeth({ radicals: false })]);
  expect(format.read(">x]").result).toBeUndefined();
  expect(format.read("?1/2#").issues).toEqual([]);
});
