import { areNext, take, type BrailleReader } from "../../shared/symbols.js";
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
  defineNemethPiece,
  defineNemethWriter,
  type NemethSlotOptions,
} from "../format.js";
import type { NemethText } from "../parts.js";
import {
  closes,
  isNumeralAt,
  levelOf,
  parseIn,
  parseNumeral,
  parseScripts,
  takeNameSpace,
  valueAt,
  type NemethParselet,
} from "../reading.js";

type BigOperator = typeof sum | typeof product | typeof integral | typeof limit;

/** Reads limits under and over a sign, or beside it as scripts. */
function parseLimits(
  reader: BrailleReader,
): { lower: Strand | null; upper: Strand | null } | undefined {
  if (!areNext(reader, "%") && !areNext(reader, "<")) {
    const start = reader.gap;
    const numeral =
      levelOf(reader) === "" && isNumeralAt(reader)
        ? parseNumeral(reader)!
        : null;
    if (numeral) reader.giveRange(numeral, { start, end: reader.gap });
    const scripts = parseScripts(reader, numeral);
    return { lower: scripts?.sub ?? null, upper: scripts?.sup ?? null };
  }
  const lower = take(reader, "%") ? parseIn(reader, "lower limit") : null;
  const upper = take(reader, "<") ? parseIn(reader, "slot") : null;
  return closes(reader, take(reader, "]")) ? { lower, upper } : undefined;
}

/** Reads the sign `cells`, with its limits, into a bead of `type`. */
const parseletFor = (
  cells: string,
  type: BigOperator,
  { isName = false } = {},
): NemethParselet =>
  defineLeafParselet({
    parse(reader) {
      // Above or below the baseline, that's the return to it.
      const modified = levelOf(reader) === "" && areNext(reader, `"${cells}`);
      if (isName && !modified) {
        const letter = /^[a-z]$/;
        if (letter.test(valueAt(reader, -1) ?? "")) return undefined;
        if (letter.test(valueAt(reader, cells.length) ?? "")) return undefined;
      }
      if (!take(reader, modified ? `"${cells}` : cells)) return undefined;
      const limits = parseLimits(reader);
      if (!limits) return undefined;
      if (isName) takeNameSpace(reader);
      return [bead(type, {}, limits)];
    },
  });

type Writer = FormatWriter<NemethText, NemethSlotOptions>;

/** Writes the limits of a bead of `type` directly under and over `sign`. */
const modifiedWriter = (
  sign: string,
  type: BigOperator,
  after: NemethText = [],
): Writer =>
  defineNemethWriter(type, (b, write) => {
    const lower = b.slots.lower ? write("lower") : undefined;
    const upper = b.slots.upper ? write("upper") : undefined;
    return lower || upper
      ? [{ kind: "modified", sign: [sign], lower, upper }, ...after]
      : [sign, ...after];
  });

/**
 * Converts sums to and from Nemeth braille, including the limits on the ∑. It's
 * one of the pieces that make up {@link defaultNemeth}, which {@link nemeth}
 * uses by default, so you only need it if you're choosing the pieces yourself,
 * as in `nemeth([symbolsNemeth(), sumsNemeth()])`.
 *
 * A sum from i = 1 to n is `⠐⠨⠠⠎⠩⠊⠀⠨⠅⠀⠼⠂⠣⠝⠻`. In Braille ASCII, which spells
 * each braille cell as a keyboard character, that's `".,s%i .k #1<n]`. The sign
 * is `.,s`, what's under it comes after `%`, and what's over it comes after
 * `<`. The `"` and `]` go around all of it.
 *
 * Limits written beside the sign, as a subscript and a superscript, are read as
 * the same sum: `.,s;k^n`.
 */
export const sumsNemeth = defineNemethPiece("sums", () => ({
  parselets: [parseletFor(".,s", sum)],
  writers: { sum: modifiedWriter(".,s", sum) },
}));

/**
 * Converts products to and from Nemeth braille, including the limits on the ∏.
 * It's one of the pieces that make up {@link defaultNemeth}, which
 * {@link nemeth} uses by default, so you only need it if you're choosing the
 * pieces yourself, as in `nemeth([symbolsNemeth(), productsNemeth()])`.
 *
 * A product from i = 1 to n is `⠐⠨⠠⠏⠩⠊⠀⠨⠅⠀⠼⠂⠣⠝⠻`. In Braille ASCII, which
 * spells each braille cell as a keyboard character, that's `".,p%i .k #1<n]`.
 * The sign is `.,p`, what's under it comes after `%`, and what's over it comes
 * after `<`. The `"` and `]` go around all of it.
 *
 * Limits written beside the sign, as a subscript and a superscript, are read as
 * the same product: `.,p;k^n`.
 */
export const productsNemeth = defineNemethPiece("products", () => ({
  parselets: [parseletFor(".,p", product)],
  writers: { product: modifiedWriter(".,p", product) },
}));

/**
 * Converts limits, such as the limit as x approaches 0, to and from Nemeth
 * braille. It's one of the pieces that make up {@link defaultNemeth}, which
 * {@link nemeth} uses by default, so you only need it if you're choosing the
 * pieces yourself, as in `nemeth([symbolsNemeth(), limitsNemeth()])`.
 *
 * That limit is `⠐⠇⠊⠍⠩⠭⠀⠫⠕⠀⠼⠴⠻`. In Braille ASCII, which spells each braille
 * cell as a keyboard character, that's `"lim%x $o #0]`: the letters `lim`, with
 * what's under them after `%`. If more math follows, there's a space first, as
 * after the name of any function.
 */
export const limitsNemeth = defineNemethPiece("limits", () => ({
  parselets: [parseletFor("lim", limit, { isName: true })],
  writers: { limit: modifiedWriter("lim", limit, [{ kind: "space" }]) },
}));

/**
 * Converts integrals to and from Nemeth braille, including the limits on the ∫.
 * It's one of the pieces that make up {@link defaultNemeth}, which
 * {@link nemeth} uses by default, so you only need it if you're choosing the
 * pieces yourself, as in `nemeth([symbolsNemeth(), integralsNemeth()])`.
 *
 * The sign with limits 0 and 1 is `⠮⠰⠴⠘⠂`. In Braille ASCII, which spells each
 * braille cell as a keyboard character, that's `!;0^1`. The limits are written
 * like a subscript and a superscript, so if more math follows, a `"` comes
 * first to return to the main line.
 *
 * Limits directly under and over the sign, as in `"!%0<1]`, are read as the
 * same integral.
 */
export const integralsNemeth = defineNemethPiece("integrals", () => ({
  parselets: [parseletFor("!", integral)],
  writers: {
    integral: defineNemethWriter(integral, (b, write) => [
      "!",
      {
        kind: "scripts",
        sub: b.slots.lower ? write("lower") : undefined,
        sup: b.slots.upper ? write("upper") : undefined,
        short: false,
      },
    ]),
  },
}));
