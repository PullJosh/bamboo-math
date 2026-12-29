import { areNext, take, type BrailleReader } from "@bamboo-math/braille";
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
 * Sum beads, written `".,s%i .k #1<n]`, with the limits directly under and
 * over the sign. Limits beside it as scripts, as in `.,s;k^n`, read as them too.
 */
export const sumsNemeth = defineNemethPiece("sums", () => ({
  parselets: [parseletFor(".,s", sum)],
  writers: { sum: modifiedWriter(".,s", sum) },
}));

/**
 * Product beads, written `".,p%i .k #1<n]`. Limits beside the sign as scripts
 * read as them too.
 */
export const productsNemeth = defineNemethPiece("products", () => ({
  parselets: [parseletFor(".,p", product)],
  writers: { product: modifiedWriter(".,p", product) },
}));

/**
 * Limit beads, written `"lim%x $o #0]`, with a space after them, as after any
 * function's name.
 */
export const limitsNemeth = defineNemethPiece("limits", () => ({
  parselets: [parseletFor("lim", limit, { isName: true })],
  writers: { limit: modifiedWriter("lim", limit, [{ kind: "space" }]) },
}));

/**
 * Integral beads, written `!;0^1"`, with the limits as scripts. Limits directly
 * under and over the sign, as in `"!%0<1]`, read as them too.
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
