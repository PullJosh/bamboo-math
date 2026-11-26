import {
  charOf,
  samePath,
  strandAt,
  type LocatedNode,
  type PositionRange,
  type Strand,
} from "@math-libraries/strands";
import { definePlugin } from "../../plugin.js";
import type { SemanticStyle } from "../../semantic-style.js";
import type { BeadAnchor, PluginView } from "../../view.js";

// The `caretMatches` plugin (ADR 0035): while the input is focused, it tags
// what matches what's at the caret with `caret-match`. A bracket beside the
// caret and its partner get `caret-match="pair"`. It's styled by
// `caret-matches.css`, beside the other stylesheets in `dom/`.

/** The chars that open a pair, and the chars that close one. */
const opening = new Set(["(", "[", "{", "|"]);
const closing = new Set([")", "]", "}", "|"]);

/**
 * Marks what matches what's at the caret, while the input is focused: a
 * bracket just before the caret, or else just after it, and its partner are
 * tagged `caret-match="pair"`. Brackets around a node pair up, nested ones
 * from the inside out, as do the left and right beads of a node written
 * between them, such as absolute value bars or a function call's parens.
 */
export const caretMatches = definePlugin("caretMatches", () => ({
  semanticStyles: (view: PluginView): SemanticStyle[] => {
    // The contents are parsed only when `parsed` is read, so it isn't read
    // while the input doesn't have focus.
    if (!view.focused) return [];
    const { parsed, state } = view;
    if (parsed === undefined) return [];
    const { head } = state.selection;
    const pairs = parsed.nodes().flatMap((n) => pairsOf(state.root, n));
    const beside = [head.gap - 1, head.gap].map((index): BeadAnchor => ({
      path: head.path,
      index,
    }));
    for (const bead of beside) {
      const pair = pairs.find((p) => p.some((b) => sameBead(b, bead)));
      if (pair) {
        return pair.map((at) => ({
          at,
          attributes: { "caret-match": "pair" },
        }));
      }
    }
    return [];
  },
}));

/** A node's pairs of brackets, each its opening bead and its closing bead. */
function pairsOf(root: Strand, n: LocatedNode): [BeadAnchor, BeadAnchor][] {
  const pairs: [BeadAnchor, BeadAnchor][] = [];
  // Its brackets, as `((x))` has, are a run before and a run after, paired
  // from the inside out.
  const [before, after] = n.brackets.runs;
  if (before && after) {
    const count = Math.min(width(before), width(after));
    for (let i = 0; i < count; i++) {
      pairs.push([
        { path: before.start.path, index: before.end.gap - 1 - i },
        { path: after.start.path, index: after.start.gap + i },
      ]);
    }
  }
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
