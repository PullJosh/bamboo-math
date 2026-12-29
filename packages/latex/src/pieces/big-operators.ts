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

/** Sum beads, written `\sum_{i=1}^{n}`. */
export const sumsLatex = defineLatexPiece("sums", () => ({
  parselets: [parseletFor("sum", sum)],
  writers: { sum: writerFor("sum", sum) },
}));

/** Product beads, written `\prod_{i=1}^{n}`. */
export const productsLatex = defineLatexPiece("products", () => ({
  parselets: [parseletFor("prod", product)],
  writers: { product: writerFor("prod", product) },
}));

/** Integral beads, written `\int_{0}^{1}`. */
export const integralsLatex = defineLatexPiece("integrals", () => ({
  parselets: [parseletFor("int", integral)],
  writers: { integral: writerFor("int", integral) },
}));

/** Limit beads, written `\lim_{x\to0}`. */
export const limitsLatex = defineLatexPiece("limits", () => ({
  parselets: [parseletFor("lim", limit)],
  writers: { limit: writerFor("lim", limit) },
}));
