import {
  strandAt,
  type LocatedNode,
  type StructsParseResult,
} from "@bamboo-math/strands";
import type { Strand } from "@bamboo-math/strands";
import { definePlugin } from "../../plugin.js";
import type { SemanticStyle } from "../../semantic-style.js";
import type { BeadAnchor } from "../../view.js";

// The `spacing` plugin (input ADR 0036), made with the same public exports
// plugin authors use. A char bead's spacing class comes from its character
// (the `typing` plugin's `data-spacing`), and spacing.css spaces it. This
// styler adds what only the parse knows: whether a `+`, `−` or `±` is a sign
// or an operation, and where a function's argument written without brackets
// starts.

/** The characters that are a sign before a term, or an operation between two. */
const signs = new Set(["+", "-", "−", "±", "∓"]);

/**
 * Puts the right amount of space around minus signs and function names. A minus
 * sign needs space around it in a − b, but not in −x, and there should be a
 * thin space in sin x. This plugin works out which is which from what the math
 * means.
 *
 * It's included in `defaults()`. If you're building your own list of plugins,
 * also import its stylesheet, `@bamboo-math/input/dom/spacing.css`. That
 * stylesheet spaces every other operator too, going only by the character, so
 * that math already typed doesn't shift as the user continues.
 *
 * If you're writing CSS of your own, the plugin marks these elements:
 *
 * - Each `+`, `−`, `±` or `∓` gets `data-bamboo-operator="prefix"` where it's a
 *   sign, as in −x, and `data-bamboo-operator="infix"` where it's an operation,
 *   as in a − b.
 * - The start of a function's argument written without brackets, such as the x
 *   in sin x, gets `data-bamboo-argument-start`.
 *
 * Where the math is unfinished and can't be parsed, a `+` or `−` has no mark.
 * The stylesheet then treats it as a sign when it comes first, or follows an
 * operator, a relation such as `=`, punctuation or an opening bracket.
 */
export const spacing = definePlugin("spacing", () => ({
  semanticStyles: ({ parsed, state }) =>
    parsed ? spacingIn(parsed, state.root) : [],
}));

/** The semantic styles of the signs, operations and arguments in the parse. */
function spacingIn(parsed: StructsParseResult, root: Strand): SemanticStyle[] {
  const infix = new Set<string>();
  const styles: SemanticStyle[] = [];
  const nodes = parsed.nodes();
  for (const n of nodes) {
    const { node } = n;
    if (node.kind === "apply" && node.operator === "add") {
      // Each term after the first starts with its operation's sign, unless
      // the sum's own `+` comes before it, as in `a + −b`.
      for (const term of childTerms(n, nodes)) {
        const first = firstBead(term);
        if (first && isSign(root, first) && !owns(n, before(first))) {
          infix.add(keyOf(first));
          styles.push({ at: first, attributes: { operator: "infix" } });
        }
      }
    }
    if (node.kind === "call" && "style" in node) {
      const argument = nodes.find(
        (c) => isArgument(n, c) && c.path.at(-1) === 0,
      );
      const first = argument && firstBead(argument);
      if (first) {
        styles.push({ at: first, attributes: { "argument-start": true } });
      }
    }
  }
  // Every other sign the parse owns is a sign before a term, or the sum's
  // own `+`.
  for (const n of nodes) {
    for (const run of n.own.runs) {
      for (let index = run.start.gap; index < run.end.gap; index++) {
        const anchor = { path: run.start.path, index };
        if (!isSign(root, anchor) || infix.has(keyOf(anchor))) continue;
        const operator =
          n.node.kind === "apply" && n.node.operator === "add"
            ? "infix"
            : "prefix";
        styles.push({ at: anchor, attributes: { operator } });
      }
    }
  }
  return styles;
}

/** The located nodes that are a sum's terms after its first. */
function childTerms(sum: LocatedNode, nodes: LocatedNode[]): LocatedNode[] {
  return nodes.filter((c) => isArgument(sum, c) && c.path.at(-1) !== 0);
}

/** Whether `c` is one of `n`'s arguments, `n.args[i]`. */
function isArgument(n: LocatedNode, c: LocatedNode): boolean {
  return (
    c.root === n.root &&
    c.path.length === n.path.length + 2 &&
    samePath(c.path.slice(0, n.path.length), n.path) &&
    c.path.at(-2) === "args"
  );
}

/** The first bead a node was parsed from, brackets included. */
function firstBead(n: LocatedNode): BeadAnchor | undefined {
  const { start, end } = n.range;
  if (start.gap >= end.gap) return undefined;
  return { path: start.path, index: start.gap };
}

/** The bead just before `anchor` in its strand. */
function before({ path, index }: BeadAnchor): BeadAnchor {
  return { path, index: index - 1 };
}

/** Whether `n` owns the bead at `anchor`. */
function owns(n: LocatedNode, { path, index }: BeadAnchor): boolean {
  return n.own.runs.some(
    (run) =>
      samePath(run.start.path, path) &&
      run.start.gap <= index &&
      index < run.end.gap,
  );
}

/** Whether the bead at `anchor` is a char bead holding a sign. */
function isSign(root: Strand, { path, index }: BeadAnchor): boolean {
  const bead = strandAt(root, path)[index];
  return (
    bead?.type === "char" &&
    signs.has((bead.properties as { value: string }).value)
  );
}

function samePath(a: readonly unknown[], b: readonly unknown[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function keyOf({ path, index }: BeadAnchor): string {
  return `${JSON.stringify(path)}:${index}`;
}
