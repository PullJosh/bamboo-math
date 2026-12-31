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
 * Highlights what matches the bracket or variable beside the caret, as code
 * editors do. With the caret next to a bracket, its partner lights up. With the
 * caret next to a variable, so does every other place that variable is used.
 *
 * It's included in `defaults()`, and its stylesheet,
 * `@bamboo-math/input/dom/caret-matches.css`, is part of `defaults.css`. Change
 * the color with `--bamboo-caret-match-color`. Nothing is highlighted while the
 * input doesn't have focus.
 *
 * The plugin looks just before the caret first, and then after it. For your own
 * CSS, it marks both brackets of a pair with `data-bamboo-caret-match="pair"`,
 * and each use of a variable with `data-bamboo-caret-match="symbol"`. A
 * variable that's used only once isn't marked. Brackets match even around
 * something unfinished, as in `(1+)`.
 *
 * Two variables with the same name don't always match. The `x` in f(x) = x² is
 * the function's own parameter, so it matches only within that definition.
 *
 * A subscript is part of a variable's name, so v₁ and v₂ don't match, and
 * neither does the x in v_max match a separate x. The exception is a variable
 * declared as indexed in the input's `structsContext`. If `a` is, then a₁ and
 * a₂ match, and a variable in the subscript counts as a use of that variable.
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
