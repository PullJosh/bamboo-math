import type { LocatedNode, StructsParseResult } from "@math-libraries/strands";
import {
  functionsOf,
  type Context,
  type Node,
  type PathStep,
} from "@math-libraries/structs";
import { definePlugin } from "../../plugin.js";
import type { SemanticStyle } from "../../semantic-style.js";

// The `uprightNames` plugin (ADR 0035), made with the same public exports
// plugin authors use. Letters are italic in the base stylesheet; this styler
// sets `upright` on what should be upright because of what it means, and
// base.css draws it, so any other styler's `upright` is drawn the same way.

/** Options for `uprightNames`. */
export interface UprightNamesOptions {
  /**
   * Whether `e` and `i` are upright too, as ISO 80000-2 writes them. By
   * default they're italic, as US textbooks write them.
   */
  uprightLetterConstants?: boolean;
}

/**
 * Upright names: sets `upright` on function names (`sin`, `log`, and any
 * function in the structs context named with more than one letter, such as
 * `lcm`), on constants such as `π` (but `e` and `i` only with
 * `uprightLetterConstants`), on a symbol's subscript when the structs
 * context doesn't index the symbol (`v_max`, not `x_i`), and on a
 * derivative's `d`s. Letters it doesn't tag stay italic, including a symbol
 * written with several letters, such as `cost`.
 */
export const uprightNames = definePlugin(
  "uprightNames",
  ({ uprightLetterConstants = false }: UprightNamesOptions = {}) => ({
    semanticStyles: ({ parsed, structsContext }) =>
      parsed
        ? uprightIn(parsed, structsContext ?? {}, uprightLetterConstants)
        : [],
  }),
);

const upright = { upright: true } as const;

/** The semantic styles of what's upright in the parsed contents. */
function uprightIn(
  parsed: StructsParseResult,
  context: Context,
  uprightLetterConstants: boolean,
): SemanticStyle[] {
  const all = parsed.nodes();
  const at = locator(all);
  const functionNames = new Set(
    functionsOf(context)
      .map(({ name }) => name)
      .filter((name) => [...name].length > 1),
  );
  const indexed = new Set(context.indexed ?? []);
  return all.flatMap((n): SemanticStyle[] => {
    const { node } = n;
    switch (node.kind) {
      case "constant":
        return uprightLetterConstants ||
          (node.name !== "e" && node.name !== "i")
          ? [{ at: n, attributes: upright }]
          : [];
      case "symbol": {
        const styles: SemanticStyle[] = [];
        if (functionNames.has(node.name)) {
          styles.push({ at: n, attributes: upright });
        }
        if (node.subscript && !indexed.has(node.name)) {
          const subscript = at(n.root, [...n.path, "subscript"]);
          if (subscript) styles.push({ at: subscript, attributes: upright });
        }
        return styles;
      }
      case "derivative":
        return [{ at: n.own, attributes: upright }];
      case "apply":
        return leibnizDs(node, n.path)
          .flatMap((path) => at(n.root, path) ?? [])
          .map((d) => ({ at: d, attributes: upright }));
      default:
        return [];
    }
  });
}

/**
 * Finds a located node by its root and its path there, if it has beads of
 * its own.
 */
function locator(
  all: readonly LocatedNode[],
): (root: Node, path: readonly PathStep[]) => LocatedNode | undefined {
  const byRoot = new Map<Node, Map<string, LocatedNode>>();
  for (const n of all) {
    let byPath = byRoot.get(n.root);
    if (!byPath) byRoot.set(n.root, (byPath = new Map()));
    byPath.set(JSON.stringify(n.path), n);
  }
  return (root, path) => byRoot.get(root)?.get(JSON.stringify(path));
}

/**
 * The paths of the `d`s of a division written as a derivative in Leibniz's
 * notation, such as `d/dx`, `dy/dx` or `d²y/dx²`: a numerator that's `d` or
 * starts with it, over a denominator that starts with `d` and has more after
 * it. None for any other node. The grammar reads such a fraction as a
 * division of products of the symbol `d`, so this finds the `d`s there.
 */
function leibnizDs(node: Node, path: readonly PathStep[]): PathStep[][] {
  if (node.kind !== "apply" || node.operator !== "divide") return [];
  const [numerator, denominator] = node.args;
  if (!numerator || !denominator) return [];
  if (denominator.kind !== "apply" || denominator.operator !== "multiply") {
    return [];
  }
  if (denominator.args.length < 2) return [];
  const bottom = dIn(denominator.args[0]!, [...path, "args", 1, "args", 0]);
  if (!bottom) return [];
  const top =
    dIn(numerator, [...path, "args", 0]) ??
    (numerator.kind === "apply" && numerator.operator === "multiply"
      ? dIn(numerator.args[0]!, [...path, "args", 0, "args", 0])
      : undefined);
  return top ? [top, bottom] : [];
}

/** The path of the `d` in `d` or a power of it, such as `d²`. */
function dIn(node: Node, path: PathStep[]): PathStep[] | undefined {
  if (node.kind === "symbol") {
    return node.name === "d" && !node.subscript ? path : undefined;
  }
  if (node.kind === "apply" && node.operator === "power") {
    return dIn(node.args[0]!, [...path, "args", 0]);
  }
  return undefined;
}
