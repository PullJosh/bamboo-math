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
  defaultUeb,
  defineUebPiece,
  defineUebWriter,
  ueb,
  parseUebSlot,
} from "@bamboo-math/ueb";
import { expect, test } from "vitest";

// The outside-in tests of Ueb's extension point (root ADR 0004): pieces of
// an author's own, written importing only from the packages' entries.

const boxed = defineBeadType({
  name: "boxed",
  layout: row(slot("body")),
});

const boxedUeb = defineUebPiece("boxed", () => ({
  parselets: [
    defineLeafParselet({
      parse(reader) {
        if (!take(reader, "$#d[<")) return undefined;
        const body = parseUebSlot(reader);
        if (!take(reader, ">")) return undefined;
        return [bead(boxed, {}, { body })];
      },
    }),
  ],
  writers: {
    boxed: defineUebWriter(boxed, (_, write) => [
      "$#d[<",
      ...write("body"),
      ">",
    ]),
  },
}));

const box = (text: string) => bead(boxed, {}, { body: chars(text) });
const ascii = (format: ReturnType<typeof ueb>, beads: Strand) =>
  format.otherSpelling!.spell(format.write(beads).result);

test("a piece adds a bead type, inside and beside the built-in ones", () => {
  const format = ueb([defaultUeb(), boxedUeb()]);
  const beads: Strand = [
    bead(fraction, {}, { numerator: [box("x+1")], denominator: chars("2") }),
    ...chars("+y"),
    box("z"),
  ];
  const text = '($#d[<x"6#a>./#b)"6y$#d[<z>';
  expect(ascii(format, beads)).toBe(text);
  expect(format.write(beads).issues).toEqual([]);
  expect(format.read(text)).toMatchObject({ result: beads, issues: [] });
});

test("without it, the bead is unwritten", () => {
  expect(ueb().write([box("x"), ...chars("+y")]).issues).toMatchObject([
    { kind: "unwritten", beadType: "boxed" },
  ]);
});

test("a piece of an author's own can write a built-in bead", () => {
  const cubes = defineUebPiece("cubes", () => ({
    writers: { subsup: defineUebWriter(subsup, () => ["_c"]) },
  }));
  const format = ueb([defaultUeb(), cubes()]);
  expect(
    ascii(format, [...chars("x"), bead(subsup, {}, { sup: chars("3") })]),
  ).toBe("x_c");
});

test("leaving a piece out leaves its cells unread", () => {
  const format = ueb([defaultUeb({ radicals: false })]);
  expect(format.read("%x+").result).toBeUndefined();
  expect(format.read("(a./b)").issues).toEqual([]);
});
