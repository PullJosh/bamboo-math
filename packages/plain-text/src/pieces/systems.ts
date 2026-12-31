import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, system } from "@bamboo-math/strands";
import { definePlainTextPiece, definePlainTextWriter } from "../format.js";
import { parseCells, type PlainTextParselet } from "../reading.js";
import { casesNext } from "./cases.js";

const systemParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const ranges = casesNext(reader, 1);
    const lines = ranges && parseCells(reader, ranges);
    const equations = lines?.map(([equation]) => ({ equation: equation! }));
    return equations && [bead(system, {}, { equations })];
  },
});

/**
 * Converts systems of equations to and from plain text. Each equation goes in
 * parentheses, and `{` and `:}` go around them all, as in `{(x+y=1),(x-y=3):}`.
 * It's one of the pieces that make up {@link defaultPlainText}, which
 * {@link plainText} uses by default, so you only need it if you're choosing the
 * pieces yourself, as in
 * `plainText([symbolsPlainText(), groupsPlainText(), systemsPlainText()])`.
 */
export const systemsPlainText = definePlainTextPiece("systems", () => ({
  parselets: [systemParselet],
  writers: {
    system: definePlainTextWriter(system, (b, write) => {
      const lines = b.slots.equations.map(
        (_, item) =>
          `(${write({ array: "equations", item, slot: "equation" }).text})`,
      );
      return { text: `{${lines.join(",")}:}`, closed: true };
    }),
  },
}));
