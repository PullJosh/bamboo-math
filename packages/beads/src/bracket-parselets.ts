import {
  defineLeafParselet,
  definePostfixParselet,
  defineScope,
} from "@math-libraries/parse";
import {
  abs,
  finiteSet,
  grouped,
  interval,
  type GroupingBrackets,
  type Node,
} from "@math-libraries/structs";
import {
  charOf,
  declineUnclosed,
  isBareTuple,
  isChar,
  type StructsParselet,
} from "./parselets.js";

/** Each opening bracket, with its partner and the grouping it writes. */
const brackets: Record<string, { close: string; grouping: GroupingBrackets }> =
  {
    "(": { close: ")", grouping: "round" },
    "[": { close: "]", grouping: "square" },
    "{": { close: "}", grouping: "curly" },
  };

const openingBrackets = Object.keys(brackets);

const closingBrackets = Object.values(brackets).map(({ close }) => close);

export interface BracketParseletOptions {
  /**
   * What a pair in parentheses, as in `(a, b)`, is: a `"tuple"` with round
   * grouping, such as a point (the default), or an open `"interval"`.
   */
  roundPair?: "tuple" | "interval";
}

/**
 * Makes a parselet for brackets and what's between them. Brackets around
 * something keep it as written, as its grouping, except around a comma list:
 *
 * - `[a, b]`, `(a, b]` and `[a, b)` are intervals, and so is `(a, b)` with
 *   `roundPair: "interval"`.
 * - `{…}` around a comma list is a finite set, and `{}` the empty set.
 * - Any other comma list keeps its brackets as its grouping: `(a, b)` is a
 *   point.
 *
 * `()` and `[]` are `empty`, and a bracket without its partner, as in `(1` or
 * `(1]`, is an `unmatchedBracket`.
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
        return open === "{" ? finiteSet() : reader.decline("empty");
      }
      if (reader.consume(isChar(...closingBrackets)) !== undefined) {
        return reader.decline("unmatchedBracket");
      }
      const inner = reader.parseRight();
      if (inner === undefined) return declineUnclosed(reader);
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
      if (open === "{" && isBareTuple(inner)) {
        return finiteSet(...inner.elements);
      }
      return grouped(inner, grouping);
    },
  });
}

/**
 * Brackets with the default options: `(a, b)` is a point, a tuple with round
 * grouping.
 */
export const defaultBracketParselet = defineBracketParselet();

/** How many absolute value bars are open around what's being parsed. */
const openBars = defineScope(0);

/**
 * `|` and what follows, up to the `|` that closes it, is an absolute value.
 * A `|` opens a bar where an operand is expected (at the start, or after an
 * operator or an opening bracket) or when no bar is open; otherwise it closes
 * the innermost open bar. So `|a|b|c|` is |a|·b·|c| and `||x|−|y||` is
 * ||x|−|y||. A bar without its partner, as in `|x`, is an
 * `unmatchedBracket`.
 */
export const absoluteValueParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const bars = reader.scope(openBars);
    // Right after an operand, inside a bar, this `|` closes that bar, so
    // leave it to the bar parselet that opened it.
    if (reader.juxtaposed && bars > 0) return undefined;
    if (reader.consume(isChar("|")) === undefined) return undefined;
    const inner = reader.withScope(openBars, bars + 1, () =>
      reader.parseRight(),
    );
    if (inner === undefined) return declineUnclosed(reader);
    if (reader.consume(isChar("|")) === undefined) {
      return reader.decline("unmatchedBracket");
    }
    return abs(inner);
  },
});

/**
 * A closing bracket after an operand that no bracket before it pairs with, as
 * in `1)`, is an `unmatchedBracket`. It's tried after any operand, whatever
 * binds it, and the bracket that pairs with a closing bracket takes it first.
 */
export const unmatchedClosingBracketParselet: StructsParselet =
  definePostfixParselet({
    bindingPower: Infinity,
    parse(reader) {
      if (reader.consume(isChar(...closingBrackets)) === undefined) {
        return undefined;
      }
      return reader.decline("unmatchedBracket");
    },
  });

/**
 * A closing bracket at the start of a strand, as in `)1`, has no bracket
 * before it to pair with, so it's an `unmatchedBracket`. Elsewhere where an
 * operand starts, as in `1+)`, the operator's issue is reported instead:
 * after the parse skips the `(` of `(1+)`, its `)` does have a partner.
 */
export const leadingClosingBracketParselet: StructsParselet =
  defineLeafParselet({
    parse(reader) {
      if (reader.gap !== 0) return undefined;
      if (reader.consume(isChar(...closingBrackets)) === undefined) {
        return undefined;
      }
      return reader.decline("unmatchedBracket");
    },
  });
