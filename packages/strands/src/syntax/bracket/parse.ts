import { grouped, interval, tuple, type Node } from "@bamboo-math/structs";
import {
  brackets,
  closingBrackets,
  isBareTuple,
  openingBrackets,
  type StructsParselet,
} from "../shared.js";
import { definePairParselet } from "../pair/parse.js";

/**
 * Configures what brackets mean to the parser. Pass it to
 * {@link bracketsGrammar}, or as the `brackets` option of
 * {@link defaultGrammar}.
 */
export interface BracketParseletOptions {
  /**
   * What two values in parentheses, such as `(0, 1)`, mean. People use the same
   * notation for two things:
   *
   * - `"tuple"`: a point, or an ordered pair.
   * - `"interval"`: all the numbers between the two, without the ends.
   *
   * @defaultValue `"tuple"`
   */
  roundPair?: "tuple" | "interval";
}

/**
 * Makes a parselet for `()`, `[]` and `{}` and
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
  return definePairParselet({
    open: openingBrackets,
    close: closingBrackets,
    // `[0, 1)` is a pair, and so is `[0)` while it's being typed, but a curly
    // bracket pairs only with its own kind.
    matches: (open, close) => (open === "{") === (close === "}"),
    empty: ({ open, close, decline }) =>
      decline(close === brackets[open]!.close ? "empty" : "unmatchedBracket"),
    build(inner, { open, close, around, decline }) {
      const closesOwn = close === brackets[open]!.close;
      if (isBareTuple(inner) && inner.elements.length === 2) {
        const [lower, upper] = inner.elements as [Node, Node];
        if (
          open !== "{" &&
          (!closesOwn || roundPair === "interval" || open === "[")
        ) {
          return interval(open as "(" | "[", lower, upper, close as ")" | "]");
        }
      }
      if (!closesOwn) return decline("unmatchedBracket");
      // A comma list takes these brackets as its own. Anything else is
      // grouped, which adds this pair outside any the inside already has,
      // so ((x)) keeps both. The core records the range of the copy built
      // here; the range inside the brackets is how anything points at
      // what's in them.
      const { grouping } = brackets[open]!;
      return around(
        isBareTuple(inner)
          ? grouping === "round"
            ? tuple(...inner.elements)
            : { ...inner, style: { brackets: grouping } }
          : grouped(inner, grouping),
      );
    },
  });
}

/**
 * The bracket parselet with default options, in
 * which `(a, b)` is a point. Made with {@link defineBracketParselet}.
 */
export const defaultBracketParselet = defineBracketParselet();
