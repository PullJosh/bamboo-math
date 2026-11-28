import type { BeadGroup } from "@math-libraries/strands";
import type { BeadRun, PluginView } from "./view.js";

// Semantic styles (ADR 0035): what a plugin's styler says beads are, as
// attributes. Whatever owns the DOM sets them on the beads' elements as
// `data-math-<name>`, and CSS draws them.

/**
 * AI-GENERATED DESCRIPTION: The attributes a semantic style sets, by name.
 * Each is set on the beads' elements as `data-math-<name>`.
 *
 * `true` sets the attribute with no value. A string or number sets it to
 * that value. `false` and `undefined` leave it off.
 */
export type SemanticAttributes = Readonly<
  Record<string, boolean | string | number | undefined>
>;

// ADR 0035.
/**
 * AI-GENERATED DESCRIPTION: Attributes a styler sets on some beads, which the
 * plugin's CSS uses to draw them, such as an upright function name.
 */
export interface SemanticStyle {
  /**
   * AI-GENERATED DESCRIPTION: The beads to style: a run of beads, or one of a
   * parsed node's bead groups (`own` or `brackets`), whose beads needn't be
   * next to each other.
   */
  at: BeadRun | BeadGroup;
  /** AI-GENERATED DESCRIPTION: The attributes to set on those beads. */
  attributes: SemanticAttributes;
}

/**
 * AI-GENERATED DESCRIPTION: One plugin's styler, as {@link InputConfig} holds
 * it.
 */
export interface SemanticStyleSource {
  /** AI-GENERATED DESCRIPTION: The plugin's name. */
  plugin: string;
  /**
   * AI-GENERATED DESCRIPTION: Works out the semantic styles from the current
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
