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

/** Sum beads, written `sum_(i=1)^n`. `∑` reads as one too. */
export const sumsPlainText = definePlainTextPiece("sums", () => ({
  parselets: [parseletFor(["sum", "∑"], sum)],
  words: { sum: "alone" },
  writers: { sum: writerFor("sum", sum) },
}));

/** Product beads, written `prod_(i=1)^n`. `∏` reads as one too. */
export const productsPlainText = definePlainTextPiece("products", () => ({
  parselets: [parseletFor(["prod", "∏"], product)],
  words: { prod: "alone" },
  writers: { product: writerFor("prod", product) },
}));

/** Integral beads, written `int_0^1`. `∫` reads as one too. */
export const integralsPlainText = definePlainTextPiece("integrals", () => ({
  parselets: [parseletFor(["int", "∫"], integral)],
  words: { int: "alone" },
  writers: { integral: writerFor("int", integral) },
}));

/** Limit beads, written `lim_(x->0)`. */
export const limitsPlainText = definePlainTextPiece("limits", () => ({
  parselets: [parseletFor(["lim"], limit)],
  words: { lim: "alone" },
  writers: { limit: writerFor("lim", limit) },
}));
