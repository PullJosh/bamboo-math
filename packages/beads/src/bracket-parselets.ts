import {
  defineLeafParselet,
  definePostfixParselet,
  defineScope,
  type Reader,
} from "@math-libraries/parse";
import {
  abs,
  finiteSet,
  type Context,
  grouped,
  interval,
  type GroupingBrackets,
  type Node,
} from "@math-libraries/structs";
import type { Bead } from "./strand.js";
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
 * something keep it as written, as its grouping: `(x)` is x with round
 * grouping and `{x}` x with curly grouping. Around a comma list:
 *
 * - `[a, b]`, `(a, b]` and `[a, b)` are intervals, and so is `(a, b)` with
 *   `roundPair: "interval"`.
 * - Any other comma list keeps its brackets as its grouping: `(a, b)` is a
 *   point, and `{a, b}` a tuple with curly grouping.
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
      return grouped(inner, grouping);
    },
  });
}

/**
 * Braces are a finite set: `{}` is the empty set, `{x}` a set of one element
 * and `{1, 2}` a set of two. Its elements are a comma list, so a tuple as an
 * element takes brackets of its own, as in `{(1, 2)}`. It's tried before the
 * bracket parselet, which takes anything else, such as a brace without its
 * partner. Remove it and braces are curly grouping.
 */
export const finiteSetParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    if (reader.consume(isChar("{")) === undefined) return undefined;
    if (reader.consume(isChar("}")) !== undefined) return finiteSet();
    const inner = reader.parseRight();
    if (inner === undefined) return undefined;
    if (reader.consume(isChar("}")) === undefined) return undefined;
    return isBareTuple(inner) ? finiteSet(...inner.elements) : finiteSet(inner);
  },
});

/**
 * Brackets with the default options: `(a, b)` is a point, a tuple with round
 * grouping.
 */
export const defaultBracketParselet = defineBracketParselet();

/**
 * How many absolute value bars are open around what's being parsed, in the
 * strand it's in: a bar pairs only with bars in its own strand.
 */
const openBars = defineScope(0, { reachesNestedSources: false });

/**
 * `|` and what follows, up to the `|` that closes it, is an absolute value.
 * A `|` opens a bar where an operand is expected (at the start, or after an
 * operator or an opening bracket) or when no bar is open; otherwise it closes
 * the innermost open bar. So `|a|b|c|` is |a|·b·|c| and `||x|−|y||` is
 * ||x|−|y||.
 *
 * A `|` that would close opens instead when closing would leave the bars
 * after it no way to pair and opening would not, so `|2|x||` is |2·|x||.
 * Only the bars after it, and whether anything is between them, decide that.
 * A bar without its partner, as in `|x`, is an `unmatchedBracket`.
 */
export const absoluteValueParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const bars = reader.scope(openBars);
    // Right after an operand, inside a bar, this `|` closes that bar, so
    // leave it to the bar parselet that opened it, unless only opening one
    // lets the bars after it pair.
    if (
      reader.juxtaposed &&
      bars > 0 &&
      (barsCanPair(reader, bars - 1, false) ||
        !barsCanPair(reader, bars + 1, true))
    ) {
      return undefined;
    }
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
 * Whether the bars after the next item, a `|`, can each pair, with `open`
 * bars open once that `|` is read, and `opened` saying whether it opened one.
 * Two bars with nothing between them can't be a pair. Nothing else about
 * what's between them counts, so this can say yes where parsing still fails,
 * but never no where it would succeed.
 */
function barsCanPair(
  reader: Reader<Bead, Node, Context>,
  open: number,
  opened: boolean,
): boolean {
  // How many bars can be open after each bar so far, by whether that bar
  // opened one or closed one.
  let afterOpening = new Set(opened ? [open] : []);
  let afterClosing = new Set(opened ? [] : [open]);
  let empty = true;
  for (let offset = 1; reader.peek(offset) !== undefined; offset++) {
    if (!isChar("|")(reader.peek(offset)!)) {
      empty = false;
      continue;
    }
    const closable = empty ? afterClosing : [...afterOpening, ...afterClosing];
    afterOpening = new Set(
      [...afterOpening, ...afterClosing].map((n) => n + 1),
    );
    afterClosing = new Set(
      [...closable].filter((n) => n > 0).map((n) => n - 1),
    );
    empty = true;
  }
  return afterOpening.has(0) || afterClosing.has(0);
}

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
