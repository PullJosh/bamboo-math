import {
  samePath,
  strandAt,
  type LocatedNode,
  type Position,
  type PositionRange,
  type Strand,
  type StructsParseResult,
} from "@math-libraries/strands";
import { charOf } from "../../strand-helpers.js";
import { definePlugin } from "../../plugin.js";
import type { SemanticStyle } from "../../semantic-style.js";
import {
  bracketPairs,
  rangeAnchorOf,
  type BeadAnchor,
  type PluginView,
  type RangeAnchor,
} from "../../view.js";

// The `caretMatches` plugin (ADR 0035): while the input is focused, it tags
// what matches what's at the caret with `caret-match`. A bracket beside the
// caret and its partner get `caret-match="pair"`, and every occurrence of the
// variable at the caret gets `caret-match="symbol"`. It's styled by
// `caret-matches.css`, beside the other stylesheets in `dom/`.

/** The chars that open a pair, and the chars that close one. */
const opening = new Set(["(", "[", "{", "|"]);
const closing = new Set([")", "]", "}", "|"]);

/**
 * AI-GENERATED DESCRIPTION: The plugin that, while the input has focus, tags
 * what matches the bracket or variable at the caret.
 *
 * A bracket just before the caret (or, failing that, just after it) and its
 * partner get `data-math-caret-match="pair"`. Partners are the brackets the
 * grammar pairs around a node, and also the opening and closing beads of
 * nodes like `|a|` and `sin(x)`.
 *
 * A variable just before the caret (or, failing that, the one the caret is
 * in) gets `data-math-caret-match="symbol"` along with every other occurrence
 * of the same variable. For a bound variable that means the symbols bound by
 * the same binder, such as every `x` in `f(x) = x²`; for a free one, every
 * free symbol with its name. A variable that occurs only once isn't tagged.
 *
 * Its styles are in `@math-libraries/input/dom/caret-matches.css`, which
 * `defaults.css` includes.
 */
export const caretMatches = definePlugin("caretMatches", () => ({
  semanticStyles: (view: PluginView): SemanticStyle[] => {
    // The contents are parsed only when `parsed` is read, so it isn't read
    // while the input doesn't have focus.
    if (!view.focused) return [];
    const { parsed, state } = view;
    if (parsed === undefined) return [];
    const { head } = state.selection;
    return [
      ...pairAt(state.root, parsed, head).map((at) => ({
        at,
        attributes: { "caret-match": "pair" },
      })),
      ...occurrencesAt(parsed, head).map((at) => ({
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
function pairAt(
  root: Strand,
  parsed: StructsParseResult,
  head: Position,
): BeadAnchor[] {
  const pairs = parsed.nodes().flatMap((n) => pairsOf(root, n));
  const beside = [head.gap - 1, head.gap].map((index): BeadAnchor => ({
    path: head.path,
    index,
  }));
  for (const bead of beside) {
    const pair = pairs.find((p) => p.some((b) => sameBead(b, bead)));
    if (pair) return pair;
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
): RangeAnchor[] {
  const symbols = parsed.nodes("symbol");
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
  const binding = at.boundBy();
  const occurrences = symbols.filter((n) => {
    const other = n.boundBy();
    if (binding === undefined) {
      return other === undefined && n.node.name === at.node.name;
    }
    return other?.binder === binding.binder && other.index === binding.index;
  });
  // A lone symbol has nothing to match, so marking it would tell nothing.
  if (occurrences.length < 2) return [];
  return occurrences.map((n) => rangeAnchorOf(n.range.inner ?? n.range));
}

/**
 * A node's pairs of brackets, each its opening bead and its closing bead:
 * the brackets around it, and its own first and last beads when they're a
 * pair.
 */
function pairsOf(root: Strand, n: LocatedNode): [BeadAnchor, BeadAnchor][] {
  const pairs = bracketPairs(n);
  // Its own beads, as `|a|` and `sin(x)` have, pair when the first opens and
  // the last closes, and both are in the node's strand.
  const own = n.own.runs.filter((run) =>
    samePath(run.start.path, n.range.start.path),
  );
  const first = own[0];
  const last = own.at(-1);
  if (first && last && (own.length > 1 || width(first) > 1)) {
    const path = n.range.start.path;
    const strand = strandAt(root, path);
    const left = first.start.gap;
    const right = last.end.gap - 1;
    if (
      opening.has(charOf(strand[left]) ?? "") &&
      closing.has(charOf(strand[right]) ?? "")
    ) {
      pairs.push([
        { path, index: left },
        { path, index: right },
      ]);
    }
  }
  return pairs;
}

/** How many beads a run has. */
function width(run: PositionRange): number {
  return run.end.gap - run.start.gap;
}

function sameBead(a: BeadAnchor, b: BeadAnchor): boolean {
  return a.index === b.index && samePath(a.path, b.path);
}
