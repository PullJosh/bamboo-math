import { areNext, take } from "../../shared/symbols.js";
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
 * Converts sums to and from Unified English Braille (UEB), including the limits
 * on the ∑. It's one of the pieces that make up {@link defaultUeb}, which
 * {@link ueb} uses by default, so you only need it if you're choosing the
 * pieces yourself, as in `ueb([symbolsUeb(), sumsUeb()])`.
 *
 * A sum from i = 1 to n is `⠠⠨⠎⠨⠢⠣⠊⠐⠶⠼⠁⠜⠨⠔⠝`. In Braille ASCII, which spells
 * each braille cell as a keyboard character, that's `,.s.5<i"7#a>.9n`. The sign
 * is `,.s`, what's under it comes after `.5`, and what's over it comes after
 * `.9`. The `<` and `>` group a limit of more than one symbol.
 *
 * Limits written beside the sign, as a subscript and a superscript, are read as
 * the same sum: `,.s5k9n`.
 */
export const sumsUeb = defineUebPiece("sums", () => ({
  parselets: [parseletFor(",.s", sum)],
  writers: { sum: writerFor(symbol(",.s"), sum) },
}));

/**
 * Converts products to and from Unified English Braille (UEB), including the
 * limits on the ∏. It's one of the pieces that make up {@link defaultUeb},
 * which {@link ueb} uses by default, so you only need it if you're choosing the
 * pieces yourself, as in `ueb([symbolsUeb(), productsUeb()])`.
 *
 * A product from i = 1 to n is `⠠⠨⠏⠨⠢⠣⠊⠐⠶⠼⠁⠜⠨⠔⠝`. In Braille ASCII, which
 * spells each braille cell as a keyboard character, that's `,.p.5<i"7#a>.9n`.
 * The sign is `,.p`, what's under it comes after `.5`, and what's over it comes
 * after `.9`. The `<` and `>` group a limit of more than one symbol.
 *
 * Limits written beside the sign, as a subscript and a superscript, are read as
 * the same product: `,.p5k9n`.
 */
export const productsUeb = defineUebPiece("products", () => ({
  parselets: [parseletFor(",.p", product)],
  writers: { product: writerFor(symbol(",.p"), product) },
}));

/**
 * Converts limits, such as the limit as x approaches 0, to and from Unified
 * English Braille (UEB). It's one of the pieces that make up
 * {@link defaultUeb}, which {@link ueb} uses by default, so you only need it if
 * you're choosing the pieces yourself, as in
 * `ueb([symbolsUeb(), limitsUeb()])`.
 *
 * That limit is `⠇⠊⠍⠨⠢⠣⠭⠳⠕⠼⠚⠜`. In Braille ASCII, which spells each braille
 * cell as a keyboard character, that's `lim.5<x\o#j>`: the letters `lim`, with
 * what's under them after `.5`. The `<` and `>` group it, since it's more than
 * one symbol.
 */
export const limitsUeb = defineUebPiece("limits", () => ({
  parselets: [parseletFor("lim", limit, { isName: true })],
  writers: { limit: writerFor({ kind: "name", letters: "lim" }, limit) },
}));

/**
 * Converts integrals to and from Unified English Braille (UEB), including the
 * limits on the ∫. It's one of the pieces that make up {@link defaultUeb},
 * which {@link ueb} uses by default, so you only need it if you're choosing the
 * pieces yourself, as in `ueb([symbolsUeb(), integralsUeb()])`.
 *
 * The sign with limits a and b is `⠮⠢⠁⠔⠃`. In Braille ASCII, which spells each
 * braille cell as a keyboard character, that's `!5a9b`. The limits are written
 * like a subscript, after `5`, and a superscript, after `9`.
 *
 * Limits directly under and over the sign, as in `!.5a.9b`, are read as the
 * same integral.
 */
export const integralsUeb = defineUebPiece("integrals", () => ({
  parselets: [parseletFor("!", integral)],
  writers: { integral: writerFor(symbol("!"), integral, ["5", "9"]) },
}));
