import type { BeadGroup } from "@bamboo-math/strands";
import type { InputConfig } from "./config.js";
import {
  rangeAnchorOf,
  rangeOfRun,
  type BeadRun,
  type PluginView,
  type RangeAnchor,
} from "./view.js";

// Semantic styles (ADR 0035): what a plugin's styler says beads are, as
// attributes. Whatever owns the DOM sets them on the beads' elements as
// `data-bamboo-<name>`, and CSS draws them.

/**
 * Each name gets `data-bamboo-` in front of it on the page, so
 * `{ number: true }` becomes `data-bamboo-number`. A string or number becomes
 * the attribute's value, `true` adds the attribute with no value, and `false`
 * or `undefined` leaves it off.
 */
export type SemanticAttributes = Readonly<
  Record<string, boolean | string | number | undefined>
>;

// ADR 0035.
/**
 * Puts attributes on part of the math in an input, so that your CSS can style
 * it. For example, a plugin can find every number and mark it with an
 * attribute, and a stylesheet can then color the numbers.
 *
 * Return a list of these from the `semanticStyles` function of a plugin made
 * with {@link definePlugin}. The styles only add attributes. How they look is
 * up to your CSS.
 *
 * @example
 * ```ts
 * import { definePlugin } from "@bamboo-math/input";
 *
 * // Marks every number. In your CSS:
 * // [data-bamboo-number] { color: blue }
 * const numbers = definePlugin("acme/numbers", () => ({
 *   semanticStyles: ({ parsed }) =>
 *     (parsed?.nodes("rational") ?? []).map((number) => ({
 *       at: number,
 *       attributes: { number: true },
 *     })),
 * }));
 * ```
 */
export interface SemanticStyle {
  /**
   * Which part of the math to mark. Usually it's a piece of the parsed math, as
   * in the example. See {@link BeadRun} for the other ways to give a run of
   * neighboring characters.
   *
   * To mark only the characters that belong to a piece itself, and not to the
   * pieces inside it, give its `own`, which for `a + b` is just the `+`. Its
   * `brackets` are the brackets around it.
   */
  at: BeadRun | BeadGroup;
  /** The attributes to add, by name. */
  attributes: SemanticAttributes;
}

/**
 * One plugin's styler, as {@link InputConfig} holds
 * it.
 */
export interface SemanticStyleSource {
  /** The plugin's name. */
  plugin: string;
  /**
   * Works out the semantic styles from the current
   * view of the input.
   */
  semanticStyles: (view: PluginView) => readonly SemanticStyle[];
}

/**
 * An attribute's value as it's set on an element: empty for `true`, or
 * nothing to set.
 */
export function attributeValue(
  value: SemanticAttributes[string],
): string | undefined {
  if (value === true) return "";
  if (value === false || value === undefined) return undefined;
  return String(value);
}

/** One attribute a semantic style sets on a run of beads. */
export interface StyledRun {
  /** The beads. */
  at: RangeAnchor;
  /** The attribute's full name, `data-bamboo-<name>`. */
  name: string;
  /** Its value, empty for `true`. */
  value: string;
}

/**
 * Every plugin's semantic styles for the view, as the attributes to set on
 * runs of beads, in plugin order, so that where two set the same attribute
 * on a bead, the later one wins, as a later style's does within a plugin.
 * A styler that throws gives none, and its error goes to `onError`, so it
 * can't stop the math from being drawn. Whatever draws the beads, an input
 * or static math, sets these on them (ADR 0035, #246).
 */
export function styledRuns(
  config: InputConfig,
  view: PluginView,
  onError: (error: unknown) => void,
): StyledRun[] {
  const styled: StyledRun[] = [];
  for (const source of config.semanticStyles ?? []) {
    let styles;
    try {
      styles = source.semanticStyles(view);
    } catch (error) {
      onError(error);
      continue;
    }
    for (const { at, attributes } of styles) {
      const runs = "runs" in at ? at.runs.map(rangeAnchorOf) : [rangeOfRun(at)];
      for (const [name, given] of Object.entries(attributes)) {
        const value = attributeValue(given);
        if (value === undefined) continue;
        for (const run of runs) {
          styled.push({ at: run, name: `data-bamboo-${name}`, value });
        }
      }
    }
  }
  return styled;
}
