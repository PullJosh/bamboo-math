import type { StructsParseResult } from "@math-libraries/strands";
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
// base.css draws it, as it draws any other styler's `upright`.

/** AI-GENERATED DESCRIPTION: Options for the {@link uprightNames} plugin. */
export interface UprightNamesOptions {
  /**
   * AI-GENERATED DESCRIPTION: Whether the constants `e` and `i` are upright,
   * as ISO 80000-2 writes them. With `false` they stay italic, as US
   * textbooks write them.
   *
   * @defaultValue `false`
   */
  uprightLetterConstants?: boolean;
}

/**
 * AI-GENERATED DESCRIPTION: The plugin that sets letters upright where their
 * meaning calls for it, by tagging their beads with `data-math-upright`.
 *
 * It tags known functions such as `sin` and `log`, functions the structs
 * context declares with names longer than one letter, such as `lcm`,
 * constants such as `π`, and the `d`s of a derivative such as `dy/dx`. It
 * tags a variable's subscript, as in `v_max`, unless the structs context
 * declares the variable as indexed, as `x_i` might be. `e` and `i` stay
 * italic unless `uprightLetterConstants` is on. Any other letter stays
 * italic, including a variable written with several letters, such as
 * `cost`.
 *
 * Since it reads the parsed contents, a letter's style can change as the user
 * types and the parse changes. The upright style itself is drawn by the base
 * stylesheet.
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
  const functionNames = new Set(
    functionsOf(context)
      .map(({ name }) => name)
      .filter((name) => [...name].length > 1),
  );
  const indexed = new Set(context.indexed ?? []);
  return parsed.nodes().flatMap((n): SemanticStyle[] => {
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
          const subscript = parsed.locatedAt([...n.path, "subscript"], n.root);
          if (subscript) styles.push({ at: subscript, attributes: upright });
        }
        return styles;
      }
      case "derivative":
        return [{ at: n.own, attributes: upright }];
      case "apply":
        return leibnizDs(node, n.path)
          .flatMap((path) => parsed.locatedAt(path, n.root) ?? [])
          .map((d) => ({ at: d, attributes: upright }));
      default:
        return [];
    }
  });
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
