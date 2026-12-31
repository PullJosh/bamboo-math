import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, radical } from "@bamboo-math/strands";
import { defineLatexPiece, defineLatexWriter } from "../format.js";
import {
  isCommand,
  parseArgument,
  parseOptionalArgument,
  type LatexParselet,
} from "../reading.js";

const radicalParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    if (reader.consume(isCommand("sqrt")) === undefined) return undefined;
    const index = parseOptionalArgument(reader);
    if (index === undefined) return undefined;
    const radicand = parseArgument(reader);
    if (radicand === undefined) return undefined;
    return [bead(radical, {}, { index, radicand })];
  },
});

/**
 * Lets {@link latex} convert square roots, such as `\sqrt{x}`, and other roots,
 * such as the cube root `\sqrt[3]{x}`. It's part of {@link defaultLatex}, so you
 * need it only when you're choosing pieces yourself.
 */
export const radicalsLatex = defineLatexPiece("radicals", () => ({
  parselets: [radicalParselet],
  writers: {
    radical: defineLatexWriter(radical, (b, write) => [
      "\\sqrt",
      b.slots.index ? ["[", write("index"), "]"] : "",
      "{",
      write("radicand"),
      "}",
    ]),
  },
}));
