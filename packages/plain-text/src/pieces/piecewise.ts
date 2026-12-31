import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, piecewise } from "@bamboo-math/strands";
import { definePlainTextPiece, definePlainTextWriter } from "../format.js";
import {
  parseCells,
  tokenAt,
  type PlainTextParselet,
  type PlainTextReader,
  type Range,
} from "../reading.js";
import { casesNext } from "./cases.js";

/**
 * Whether `range` is only the word "otherwise" or "else", in double quotes or
 * not. The word is letters among the tokens, since anywhere else that's what
 * it means.
 */
function isOtherwise(reader: PlainTextReader, [start, end]: Range): boolean {
  let text = "";
  for (let i = start; i < end; i++) text += tokenAt(reader, i)!.value;
  return /^(["“]?)(otherwise|else)(["”]?)$/.test(text);
}

/**
 * `{(x, if x>=0),(-x, if x<0):}` writes a piecewise bead. In
 * `{(1, if x>0),(0, otherwise):}`, the last value is the bead's `otherwise`.
 */
const piecewiseParselet: PlainTextParselet = defineLeafParselet({
  parse(reader) {
    const ranges = casesNext(reader, 2);
    if (ranges === undefined) return undefined;
    const hasOtherwise =
      ranges.length > 1 && isOtherwise(reader, ranges.at(-1)![1]!);
    const conditions = ranges.map(([, condition]) => condition!);
    if (hasOtherwise) conditions.pop();
    const startsWithIf = conditions.every(
      ([start]) => tokenAt(reader, start)?.value === "if",
    );
    const rows = parseCells(
      reader,
      ranges.map(([value], i) => {
        const condition = conditions[i];
        if (!condition) return [value!];
        const [start, end] = condition;
        return [value!, [startsWithIf ? start + 1 : start, end]];
      }),
    );
    const otherwise = hasOtherwise ? rows?.pop()![0] : undefined;
    const cases = rows?.map(([value, condition]) => ({
      value: value!,
      condition: condition!,
    }));
    const separator = startsWithIf ? "if" : ",";
    return cases && [bead(piecewise, { separator }, { cases, otherwise })];
  },
});

/**
 * Converts piecewise functions to and from plain text. A piecewise function is
 * a list of values, each with the condition it's for. It's one of the pieces
 * that make up {@link defaultPlainText}, which {@link plainText} uses by
 * default, so you only need it if you're choosing the pieces yourself, as in
 * `plainText([symbolsPlainText(), groupsPlainText(), piecewisePlainText()])`.
 *
 * Each case goes in parentheses, and `{` and `:}` go around them all, so
 * `{(x, if x>=0),(-x, if x<0):}` is the absolute value of x. The word `if` is
 * optional, but use it for every condition or for none. It's written only if
 * the math has it. After at least one other case, the last condition can be the
 * word `otherwise`.
 */
export const piecewisePlainText = definePlainTextPiece("piecewise", () => ({
  parselets: [piecewiseParselet],
  words: { if: "alone" },
  writers: {
    piecewise: definePlainTextWriter(piecewise, (b, write) => {
      const word = b.properties.separator === "if" ? "if " : "";
      const lines = b.slots.cases.map((_, item) => {
        const value = write({ array: "cases", item, slot: "value" });
        const condition = write({ array: "cases", item, slot: "condition" });
        return `(${value.text}, ${word}${condition.text})`;
      });
      if (b.slots.otherwise) {
        lines.push(`(${write("otherwise").text}, otherwise)`);
      }
      return { text: `{${lines.join(",")}:}`, closed: true };
    }),
  },
}));
