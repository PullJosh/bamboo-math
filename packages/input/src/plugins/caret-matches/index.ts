import { symbolKey, type Context, type SymbolNode } from "@bamboo-math/structs";
import {
  samePath,
  type LocatedNode,
  type Position,
  type StructsParseResult,
} from "@bamboo-math/strands";
import { definePlugin } from "../../plugin.js";
import type { SemanticStyle } from "../../semantic-style.js";
import {
  rangeAnchorOf,
  type BeadAnchor,
  type PluginView,
  type RangeAnchor,
} from "../../view.js";
import { isPartOfName } from "../name-subscripts.js";

// The `caretMatches` plugin (ADR 0035): while the input is focused, it tags
// what matches what's at the caret with `caret-match`. A bracket beside the
// caret and its partner get `caret-match="pair"`, and every occurrence of the
// variable at the caret gets `caret-match="symbol"`. It's styled by
// `caret-matches.css`, beside the other stylesheets in `dom/`.

/**
 * The plugin that, while the input has focus, tags
 * what matches the bracket or variable at the caret.
 *
 * A bracket just before the caret (or, failing that, just after it) and its
 * partner get `data-bamboo-caret-match="pair"`. Partners are any two
 * the parse pairs up, even around something unfinished, as in `(1+)`.
 *
 * A variable just before the caret (or, failing that, the one the caret is
 * in) gets `data-bamboo-caret-match="symbol"` along with every other occurrence
 * of the same variable. For a bound variable that means the symbols bound by
 * the same binder, such as every `x` in `f(x) = x²`; for a free one, every
 * free symbol with its name. A variable that occurs only once isn't tagged.
 *
 * A subscript is part of a variable's name, so `v_1` and `v_2` don't match,
 * unless the structs context declares the variable as indexed, as `a` might
 * be: then `a_1` and `a_2` do.
 * A letter in a subscript that's part of a name, such as the `x` in `v_max`,
 * isn't an occurrence of `x`, but one in the subscript of a variable the
 * structs context declares as indexed is.
 *
 * Its styles are in `@bamboo-math/input/dom/caret-matches.css`, which
 * `defaults.css` includes.
 */
export const caretMatches = definePlugin("caretMatches", () => ({
  semanticStyles: (view: PluginView): SemanticStyle[] => {
    // The contents are parsed only when `parsed` is read, so it isn't read
    // while the input doesn't have focus.
    if (!view.focused) return [];
    const { parsed, state, structsContext } = view;
    if (parsed === undefined) return [];
    const { head } = state.selection;
    return [
      ...pairAt(parsed, head).map((at) => ({
        at,
        attributes: { "caret-match": "pair" },
      })),
      ...occurrencesAt(parsed, head, structsContext).map((at) => ({
        at,
        attributes: { "caret-match": "symbol" },
      })),
    ];
  },
}));

/**
 * The bracket just before the caret, or else just after it, and its partner,
 * or nothing when neither is a bracket that pairs.
 */
function pairAt(parsed: StructsParseResult, head: Position): BeadAnchor[] {
  const { path, gap } = head;
  const pairs = parsed.pairs.filter((pair) => samePath(pair.path, path));
  for (const index of [gap - 1, gap]) {
    const pair = pairs.find((p) => p.open === index || p.close === index);
    if (pair) return [pair.open, pair.close].map((at) => ({ path, index: at }));
  }
  return [];
}

/**
 * Every occurrence of the symbol at the caret: the one just before it, or
 * else the one the caret is in or just before, not counting brackets around
 * it, as in `(x)`. That's the symbols bound by the same binder at the same
 * index when it's bound, or the free symbols of its name when it's free.
 * Nothing when the symbol occurs only once.
 */
function occurrencesAt(
  parsed: StructsParseResult,
  head: Position,
  context: Context | undefined,
): RangeAnchor[] {
  const symbols = parsed
    .nodes("symbol")
    .filter((n) => !isPartOfName(n, context));
  /** A symbol's beads inside any brackets, if the caret is in its strand. */
  const inside = (n: LocatedNode) => {
    const { start, end } = n.range.inner ?? n.range;
    return samePath(start.path, head.path) ? { start, end } : undefined;
  };
  const at =
    symbols.find((n) => inside(n)?.end.gap === head.gap) ??
    symbols.find((n) => {
      const range = inside(n);
      return range && range.start.gap <= head.gap && head.gap < range.end.gap;
    });
  if (at === undefined) return [];
  /** The full name, such as `v_max`, or without the index if it has one. */
  const nameOf = (symbol: SymbolNode) =>
    context?.indexed?.includes(symbol.name) ? symbol.name : symbolKey(symbol);
  const binding = at.boundBy();
  const occurrences = symbols.filter((n) => {
    const other = n.boundBy();
    if (binding === undefined) {
      return other === undefined && nameOf(n.node) === nameOf(at.node);
    }
    return other?.binder === binding.binder && other.index === binding.index;
  });
  // A lone symbol has nothing to match, so marking it would tell nothing.
  if (occurrences.length < 2) return [];
  return occurrences.map((n) => rangeAnchorOf(n.range.inner ?? n.range));
}
