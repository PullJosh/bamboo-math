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
  defineLatexPiece,
  defineLatexWriter,
  type LatexPart,
} from "../format.js";
import { isCommand, type LatexParselet } from "../reading.js";
import { parseScripts, writtenScripts } from "./scripts.js";

type BigOperator = typeof sum | typeof product | typeof integral | typeof limit;

/**
 * Reads `\name`, with any scripts after it as its limits, into a bead of
 * `type`. What it applies to follows as ordinary beads.
 */
const parseletFor = (name: string, type: BigOperator): LatexParselet =>
  defineLeafParselet({
    parse(reader) {
      if (reader.consume(isCommand(name)) === undefined) return undefined;
      const scripts = parseScripts(reader);
      return (
        scripts && [bead(type, {}, { upper: scripts.sup, lower: scripts.sub })]
      );
    },
  });

/** Writes a bead of `type` as `\name` with its limits as scripts. */
const writerFor = (name: string, type: BigOperator): FormatWriter<LatexPart> =>
  defineLatexWriter(type, (b, write) => [
    `\\${name}`,
    writtenScripts(
      b.slots.lower && write("lower"),
      b.slots.upper && write("upper"),
    ),
  ]);

/**
 * Lets {@link latex} convert sums written with a sigma, such as
 * `\sum_{i=1}^{n} i`. It's part of {@link defaultLatex}, so you need it only
 * when you're choosing pieces yourself.
 *
 * It handles the sign and its limits, and either limit can be left out. What's
 * being added up comes after them as ordinary math.
 */
export const sumsLatex = defineLatexPiece("sums", () => ({
  parselets: [parseletFor("sum", sum)],
  writers: { sum: writerFor("sum", sum) },
}));

/**
 * Lets {@link latex} convert products written with a capital pi, such as
 * `\prod_{i=1}^{n} i`. It's part of {@link defaultLatex}, so you need it only
 * when you're choosing pieces yourself. For ordinary multiplication, such as
 * `2 \times 3`, see {@link symbolsLatex}.
 *
 * It handles the sign and its limits, and either limit can be left out. What's
 * being multiplied comes after them as ordinary math.
 */
export const productsLatex = defineLatexPiece("products", () => ({
  parselets: [parseletFor("prod", product)],
  writers: { product: writerFor("prod", product) },
}));

/**
 * Lets {@link latex} convert integrals, such as `\int_{0}^{1} x\,dx`. It's part
 * of {@link defaultLatex}, so you need it only when you're choosing pieces
 * yourself.
 *
 * It handles the sign and its limits, and either limit can be left out. What's
 * being integrated, including the `dx`, comes after them as ordinary math.
 */
export const integralsLatex = defineLatexPiece("integrals", () => ({
  parselets: [parseletFor("int", integral)],
  writers: { integral: writerFor("int", integral) },
}));

/**
 * Lets {@link latex} convert limits, such as `\lim_{x\to0} \frac{1}{x}`. It's
 * part of {@link defaultLatex}, so you need it only when you're choosing pieces
 * yourself.
 *
 * It handles `\lim` and what's written under it. The expression that the limit
 * is of comes after them as ordinary math.
 */
export const limitsLatex = defineLatexPiece("limits", () => ({
  parselets: [parseletFor("lim", limit)],
  writers: { limit: writerFor("lim", limit) },
}));
