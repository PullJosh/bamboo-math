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
 * The attributes a semantic style sets, by name.
 * Each is set on the beads' elements as `data-bamboo-<name>`.
 *
 * `true` sets the attribute with no value. A string or number sets it to
 * that value. `false` and `undefined` leave it off.
 */
export type SemanticAttributes = Readonly<
  Record<string, boolean | string | number | undefined>
>;

// ADR 0035.
/**
 * Attributes a styler sets on some beads, which the
 * plugin's CSS uses to draw them, such as an upright function name.
 */
export interface SemanticStyle {
  /**
   * The beads to style: a run of beads, or one of a
   * parsed node's bead groups (`own` or `brackets`), whose beads needn't be
   * next to each other.
   */
  at: BeadRun | BeadGroup;
  /** The attributes to set on those beads. */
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
