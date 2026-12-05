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

/** AI-GENERATED DESCRIPTION: Options for {@link defineBracketParselet}. */
export interface BracketParseletOptions {
  /**
   * AI-GENERATED DESCRIPTION: What two values in parentheses, as in
   * `(a, b)`, mean: a point, which is a `"tuple"` in round brackets, or an
   * open `"interval"`. Defaults to `"tuple"`.
   */
  roundPair?: "tuple" | "interval";
}

/**
 * AI-GENERATED DESCRIPTION: Makes a parselet for `()`, `[]` and `{}` and
 * what's between them. Brackets around a single value are kept as the
 * value's grouping, so `(x)` is x grouped in round brackets, and `((x))`
 * keeps both pairs. Around two values separated by a comma:
 *
 * - `[a, b]`, `(a, b]` and `[a, b)` are intervals, and so is `(a, b)` when
 *   `roundPair` is `"interval"`.
 * - Otherwise the brackets belong to a tuple: `(a, b)` is a point and
 *   `{a, b}` is a tuple in curly brackets. Longer lists, such as
 *   `(a, b, c)`, are always tuples.
 *
 * Empty brackets, such as `()`, are reported as `empty`. A bracket without
 * its partner, as in `(1` or `(1]`, is reported as an `unmatchedBracket`.
 * In the default grammar {@link finiteSetParselet} reads braces first, so
 * braces are sets there.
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
 * AI-GENERATED DESCRIPTION: The bracket parselet with default options, in
 * which `(a, b)` is a point. Made with {@link defineBracketParselet}.
 */
export const defaultBracketParselet = defineBracketParselet();
