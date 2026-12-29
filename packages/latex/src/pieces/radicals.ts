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

/** Radical beads, written `\sqrt{x}`, or `\sqrt[3]{x}` with an index. */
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
