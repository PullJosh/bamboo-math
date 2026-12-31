import { defineLeafParselet } from "@bamboo-math/parse";
import {
  bead,
  integral,
  limit,
  product,
  sum,
  type FormatWriter,
} from "@bamboo-math/strands";
import {
  definePlainTextPiece,
  definePlainTextWriter,
  type PlainTextPart,
} from "../format.js";
import {
  endsOperand,
  operatorPower,
  type PlainTextParselet,
} from "../reading.js";
import { parseScripts, writtenScripts } from "./scripts.js";

type BigOperator = typeof sum | typeof product | typeof integral | typeof limit;

/**
 * Reads any of `names`, with the scripts after it as its limits, into a bead
 * of `type`: `sum_(i=1)^n`. A slash after one doesn't take it into the
 * fraction.
 */
const parseletFor = (
  names: readonly string[],
  type: BigOperator,
): PlainTextParselet =>
  defineLeafParselet({
    parse(reader) {
      if (!reader.consume(({ value }) => names.includes(value))) {
        return undefined;
      }
      const scripts = parseScripts(reader);
      if (scripts === undefined) return undefined;
      const sign = bead(type, {}, { upper: scripts.sup, lower: scripts.sub });
      if (endsOperand(reader)) return [sign];
      const body = reader.parseRight({ bindingPower: operatorPower });
      return body && [sign, ...body];
    },
  });

/** Writes a bead of `type` as `name` with its limits as scripts. */
const writerFor = (
  name: string,
  type: BigOperator,
): FormatWriter<PlainTextPart> =>
  definePlainTextWriter(type, (b, write) => ({
    text:
      name +
      writtenScripts(
        b.slots.lower && write("lower"),
        b.slots.upper && write("upper"),
      ),
    closed: true,
  }));

/**
 * Converts sums to and from plain text, with their limits: `sum_(i=1)^n` is the
 * sum from i = 1 to n. It's one of the pieces that make up
 * {@link defaultPlainText}, which {@link plainText} uses by default, so you
 * only need it if you're choosing the pieces yourself, as in
 * `plainText([symbolsPlainText(), groupsPlainText(), sumsPlainText()])`.
 *
 * The sign `∑` is read the same way as the word. The word has to stand apart
 * from other letters, so `sum_i x` is a sum and `sumx` is four letters.
 */
export const sumsPlainText = definePlainTextPiece("sums", () => ({
  parselets: [parseletFor(["sum", "∑"], sum)],
  words: { sum: "alone" },
  writers: { sum: writerFor("sum", sum) },
}));

/**
 * Converts products to and from plain text, with their limits: `prod_(i=1)^n`
 * is the product from i = 1 to n. It's one of the pieces that make up
 * {@link defaultPlainText}, which {@link plainText} uses by default, so you
 * only need it if you're choosing the pieces yourself, as in
 * `plainText([symbolsPlainText(), groupsPlainText(), productsPlainText()])`.
 *
 * The sign `∏` is read the same way as the word. The word has to stand apart
 * from other letters, so `prod_i x` is a product and `prodx` is five letters.
 */
export const productsPlainText = definePlainTextPiece("products", () => ({
  parselets: [parseletFor(["prod", "∏"], product)],
  words: { prod: "alone" },
  writers: { product: writerFor("prod", product) },
}));

/**
 * Converts integrals to and from plain text, with their limits: `int_0^1` is
 * the integral from 0 to 1. It's one of the pieces that make up
 * {@link defaultPlainText}, which {@link plainText} uses by default, so you
 * only need it if you're choosing the pieces yourself, as in
 * `plainText([symbolsPlainText(), groupsPlainText(), integralsPlainText()])`.
 *
 * The sign `∫` is read the same way as the word. The word has to stand apart
 * from other letters, so `int x` is an integral and `intx` is four letters.
 */
export const integralsPlainText = definePlainTextPiece("integrals", () => ({
  parselets: [parseletFor(["int", "∫"], integral)],
  words: { int: "alone" },
  writers: { integral: writerFor("int", integral) },
}));

/**
 * Converts limits to and from plain text: `lim_(x->0)` is the limit as x
 * approaches 0. It's one of the pieces that make up {@link defaultPlainText},
 * which {@link plainText} uses by default, so you only need it if you're
 * choosing the pieces yourself, as in
 * `plainText([symbolsPlainText(), groupsPlainText(), limitsPlainText()])`.
 *
 * The word has to stand apart from other letters, so `lim x` is a limit and
 * `limx` is four letters.
 */
export const limitsPlainText = definePlainTextPiece("limits", () => ({
  parselets: [parseletFor(["lim"], limit)],
  words: { lim: "alone" },
  writers: { limit: writerFor("lim", limit) },
}));
