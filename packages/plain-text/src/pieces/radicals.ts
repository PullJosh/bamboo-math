import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, chars, radical } from "@bamboo-math/strands";
import { definePlainTextPiece, definePlainTextWriter } from "../format.js";
import {
  endsOperand,
  isGroupNext,
  parseAtom,
  ungrouped,
  type PlainTextParselet,
} from "../reading.js";

/** Root signs with an index in them, and the index. */
const rootSigns: Readonly<Record<string, string>> = { "∛": "3", "∜": "4" };

/** `sqrt(x)`, `sqrt x`, `√x` or `∛x`, and `root(3)(x)`, write a radical bead. */
const radicalParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const name = reader.consume(
      ({ kind, value }) =>
        value === "√" ||
        Object.hasOwn(rootSigns, value) ||
        (kind === "word" && (value === "sqrt" || value === "root")),
    );
    if (name === undefined) return undefined;
    if (name.value !== "root") {
      // With nothing under it, it's only the word or sign.
      if (endsOperand(reader)) return chars(name.value);
      const radicand = parseAtom(reader);
      const index = rootSigns[name.value];
      return (
        radicand && [
          bead(
            radical,
            {},
            {
              radicand: ungrouped(radicand),
              ...(index && { index: chars(index) }),
            },
          ),
        ]
      );
    }
    const first = reader.peek();
    const both =
      isGroupNext(reader) &&
      isGroupNext(reader, first!.partner! + 1 - reader.gap);
    if (!both) return chars("root");
    const index = parseAtom(reader);
    const radicand = index && parseAtom(reader);
    return (
      radicand && [
        bead(
          radical,
          {},
          { index: ungrouped(index), radicand: ungrouped(radicand) },
        ),
      ]
    );
  },
});

/**
 * Converts square roots and other roots to and from plain text. A square root
 * is `sqrt(x)`, and a cube root is `root(3)(x)`. It's one of the pieces that
 * make up {@link defaultPlainText}, which {@link plainText} uses by default, so
 * you only need it if you're choosing the pieces yourself, as in
 * `plainText([symbolsPlainText(), groupsPlainText(), radicalsPlainText()])`.
 *
 * It also reads `√x` and `∛x`. Both words are found even with other letters
 * before them, and `sqrt` doesn't need parentheses around a single number or
 * letter, so `2asqrt2` works.
 */
export const radicalsPlainText = definePlainTextPiece("radicals", () => ({
  parselets: [radicalParselet],
  words: { sqrt: "anywhere", root: "anywhere" },
  writers: {
    radical: definePlainTextWriter(radical, (b, write) => ({
      text: b.slots.index
        ? `root(${write("index").text})(${write("radicand").text})`
        : `sqrt(${write("radicand").text})`,
      closed: true,
    })),
  },
}));
