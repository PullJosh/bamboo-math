import type { BeadGroup } from "@math-libraries/strands";
import type { BeadRun, PluginView } from "./view.js";

// Semantic styles (ADR 0035): what a plugin's styler says beads are, as
// attributes. Whatever owns the DOM sets them on the beads' elements as
// `data-math-<name>`, and CSS draws them.

/**
 * A semantic style's attributes, by name: `true` gives a bare attribute, a
 * string or a number gives one with that value (a number written as a
 * string), and `false` or `undefined` give none.
 */
export type SemanticAttributes = Readonly<
  Record<string, boolean | string | number | undefined>
>;

/**
 * Attributes a styler gives to the beads it's `at`: a run of beads, as an
 * overlay is at, or one of a node's bead groups (`own` or `brackets`), whose
 * beads can have gaps between them.
 */
export interface SemanticStyle {
  at: BeadRun | BeadGroup;
  attributes: SemanticAttributes;
}

/** A plugin's styler, as a config holds it. */
export interface SemanticStyleSource {
  plugin: string;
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
