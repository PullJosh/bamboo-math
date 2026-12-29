import { areNext, take } from "@bamboo-math/braille";
import { defineLeafParselet } from "@bamboo-math/parse";
import {
  bead,
  integral,
  limit,
  product,
  sum,
  type FormatWriter,
  type Strand,
} from "@bamboo-math/strands";
import {
  defineUebPiece,
  defineUebWriter,
  type UebSlotOptions,
} from "../format.js";
import type { UebPart, UebText } from "../parts.js";
import {
  isAfterLetter,
  parseUebItem,
  placeOf,
  takeNameSpace,
  valueAt,
  type UebParselet,
} from "../reading.js";

type BigOperator = typeof sum | typeof product | typeof integral | typeof limit;

/**
 * Reads the sign `cells`, with its limits directly under and over it or beside
 * it, into a bead of `type`.
 */
const parseletFor = (
  cells: string,
  type: BigOperator,
  { isName = false } = {},
): UebParselet =>
  defineLeafParselet({
    parse(reader) {
      if (!areNext(reader, cells)) return undefined;
      if (isName) {
        const letter = /^[a-z]$/;
        if (placeOf(reader) === "item") return undefined;
        if (isAfterLetter(reader)) return undefined;
        if (letter.test(valueAt(reader, cells.length) ?? "")) return undefined;
      }
      take(reader, cells);
      let lower: Strand | null | undefined = null;
      let upper: Strand | null | undefined = null;
      for (;;) {
        if (!lower && (take(reader, ".5") || take(reader, "5"))) {
          lower = parseUebItem(reader);
        } else if (!upper && (take(reader, ".9") || take(reader, "9"))) {
          upper = parseUebItem(reader);
        } else break;
        if (lower === undefined || upper === undefined) return undefined;
      }
      if (isName) takeNameSpace(reader);
      return [bead(type, {}, { lower, upper })];
    },
  });

/** Writes a bead of `type` as `sign`, with its limits after indicators. */
const writerFor = (
  sign: UebPart,
  type: BigOperator,
  [under, over]: readonly [string, string] = [".5", ".9"],
): FormatWriter<UebText, UebSlotOptions> =>
  defineUebWriter(type, (b, write) => {
    const parts: UebPart[] = [sign];
    if (b.slots.lower) {
      parts.push({
        kind: "script",
        indicator: under,
        contents: write("lower"),
      });
    }
    if (b.slots.upper) {
      parts.push({ kind: "script", indicator: over, contents: write("upper") });
    }
    return parts;
  });

const symbol = (cells: string): UebPart => ({ kind: "symbol", cells });

/**
 * Sum beads, written `,.s.5<i"7#a>.9n`, with the limits directly under and over
 * the sign. Limits beside it as scripts, as in `,.s5k9n`, read as them too.
 */
export const sumsUeb = defineUebPiece("sums", () => ({
  parselets: [parseletFor(",.s", sum)],
  writers: { sum: writerFor(symbol(",.s"), sum) },
}));

/**
 * Product beads, written `,.p.5<i"7#a>.9n`. Limits beside the sign as scripts
 * read as them too.
 */
export const productsUeb = defineUebPiece("products", () => ({
  parselets: [parseletFor(",.p", product)],
  writers: { product: writerFor(symbol(",.p"), product) },
}));

/** Limit beads, written `lim.5<x\o#j>`. */
export const limitsUeb = defineUebPiece("limits", () => ({
  parselets: [parseletFor("lim", limit, { isName: true })],
  writers: { limit: writerFor({ kind: "name", letters: "lim" }, limit) },
}));

/**
 * Integral beads, written `!5a9b`, with the limits as scripts. Limits directly
 * under and over the sign, as in `!.5a.9b`, read as them too.
 */
export const integralsUeb = defineUebPiece("integrals", () => ({
  parselets: [parseletFor("!", integral)],
  writers: { integral: writerFor(symbol("!"), integral, ["5", "9"]) },
}));
