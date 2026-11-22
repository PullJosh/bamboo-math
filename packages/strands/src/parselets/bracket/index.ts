import { defineLeafParselet } from "@math-libraries/parse";
import { grouped, interval, tuple, type Node } from "@math-libraries/structs";
import {
  brackets,
  charOf,
  closingBrackets,
  declineUnclosed,
  isBareTuple,
  isChar,
  openingBrackets,
  type StructsParselet,
} from "../shared.js";

export interface BracketParseletOptions {
  /**
   * What a pair in parentheses, as in `(a, b)`, is: a `"tuple"` in round
   * brackets, such as a point (the default), or an open `"interval"`.
   */
  roundPair?: "tuple" | "interval";
}

/**
 * Makes a parselet for brackets and what's between them. Brackets around
 * something keep it as written, as its grouping: `(x)` is x with round
 * grouping and `{x}` x with curly grouping. Around a comma list:
 *
 * - `[a, b]`, `(a, b]` and `[a, b)` are intervals, and so is `(a, b)` with
 *   `roundPair: "interval"`.
 * - Any other comma list is a tuple in those brackets, as its own
 *   `brackets` and not its grouping: `(a, b)` is a point, and `{a, b}` a
 *   tuple in curly brackets. A tuple already in brackets is grouped, so
 *   `((a, b))` is a point in one more pair.
 *
 * In the default parselets, braces are finite sets instead, because
 * `finiteSetParselet` is tried first; with it removed, braces are curly
 * grouping as above. `()`, `[]` and `{}` are `empty`, and a bracket without
 * its partner, as in `(1` or `(1]`, is an `unmatchedBracket`.
 */
export function defineBracketParselet(
  options: BracketParseletOptions = {},
): StructsParselet {
  const roundPair = options.roundPair ?? "tuple";
  return defineLeafParselet({
    parse(reader) {
      const opener = reader.consume(isChar(...openingBrackets));
      if (opener === undefined) return undefined;
      const open = charOf(opener)!;
      const { close, grouping } = brackets[open]!;
      if (reader.consume(isChar(close)) !== undefined) {
        return reader.decline("empty");
      }
      if (reader.consume(isChar(...closingBrackets)) !== undefined) {
        return reader.decline("unmatchedBracket");
      }
      const start = reader.gap;
      const inner = reader.parseRight();
      if (inner === undefined) return declineUnclosed(reader);
      const end = reader.gap;
      const closer = reader.consume(isChar(...closingBrackets));
      if (closer === undefined) return reader.decline("unmatchedBracket");
      const closed = charOf(closer)!;
      if (isBareTuple(inner) && inner.elements.length === 2) {
        const [lower, upper] = inner.elements as [Node, Node];
        const isInterval =
          open !== "{" &&
          closed !== "}" &&
          (open !== "(" || closed !== ")" || roundPair === "interval");
        if (isInterval) {
          return interval(open as "(" | "[", lower, upper, closed as ")" | "]");
        }
      }
      if (closed !== close) return reader.decline("unmatchedBracket");
      // A comma list takes these brackets as its own. Anything else is
      // grouped, which adds this pair outside any the inside already has,
      // so ((x)) keeps both. The core records the range of the copy built
      // here; the range inside the brackets is how anything points at
      // what's in them.
      const result = isBareTuple(inner)
        ? grouping === "round"
          ? tuple(...inner.elements)
          : { ...inner, style: { brackets: grouping } }
        : grouped(inner, grouping);
      reader.giveRange(result, { inner: { start, end } });
      return result;
    },
  });
}

/**
 * Brackets with the default options: `(a, b)` is a point, a tuple in round
 * brackets.
 */
export const defaultBracketParselet = defineBracketParselet();
