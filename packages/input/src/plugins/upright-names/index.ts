import type { StructsParseResult } from "@bamboo-math/strands";
import {
  functionsOf,
  type Context,
  type Node,
  type PathStep,
} from "@bamboo-math/structs";
import { definePlugin } from "../../plugin.js";
import type { SemanticStyle } from "../../semantic-style.js";

// The `uprightNames` plugin (ADR 0035), made with the same public exports
// plugin authors use. Letters are italic in the base stylesheet; this styler
// sets `upright` on what should be upright because of what it means, and
// base.css draws it, as it draws any other styler's `upright`.

/**
 * Changes which letters the {@link uprightNames} plugin makes upright. Pass
 * these options to it directly, or through the defaults, as in
 * `defaults({ uprightNames: { … } })`.
 */
export interface UprightNamesOptions {
  /**
   * Whether the constants `e` and `i` are drawn upright. The ISO 80000-2
   * standard for math notation draws them upright. US textbooks usually draw
   * them italic, as this plugin does by default.
   *
   * @defaultValue `false`
   */
  uprightLetterConstants?: boolean;
}

/**
 * Draws function names such as `sin` in upright letters, as printed math does.
 * Without this plugin, every Latin letter is drawn italic, like a variable.
 * It's included in `defaults()`.
 *
 * These are upright:
 *
 * - Known functions, such as `sin` and `log`.
 * - Functions you've declared in the input's `structsContext`, if their names
 *   have more than one letter, such as `lcm`.
 * - Constants, such as π. `e` and `i` stay italic unless you turn on
 *   `uprightLetterConstants`.
 * - The `d`s of a derivative, as in dy/dx.
 * - A variable's subscript, as in v_max. The exception is a variable declared
 *   in `structsContext` as indexed, such as the x of x_i, whose subscript is a
 *   value and not part of its name.
 *
 * Every other letter stays italic, even in a variable whose name has several
 * letters, such as `cost`.
 *
 * The plugin goes by what the math means, so a letter can change style as the
 * user types: `s` and `i` are italic until an `n` completes `sin`. An input
 * with no grammar has no meaning to go by, and nothing in it is made upright.
 *
 * To style the same letters yourself, use the attribute the plugin puts on
 * them, `data-bamboo-upright`. The base stylesheet, which `defaults.css`
 * includes, is what draws them upright.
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
