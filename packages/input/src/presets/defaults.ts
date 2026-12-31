import { definePreset } from "../plugin.js";
import { bracketDepth } from "../plugins/bracket-depth/index.js";
import { caretMatches } from "../plugins/caret-matches/index.js";
import { editing } from "../plugins/editing/index.js";
import { fractions } from "../plugins/fractions/index.js";
import { greek } from "../plugins/greek/index.js";
import { integralShorthands, integrals } from "../plugins/integrals/index.js";
import { limitShorthands, limits } from "../plugins/limits/index.js";
import { matrices, matrixShorthands } from "../plugins/matrices/index.js";
import { names } from "../plugins/names/index.js";
import { parameters } from "../plugins/parameters/index.js";
import { piecewiseFunctions } from "../plugins/piecewise-functions/index.js";
import { productShorthands, products } from "../plugins/products/index.js";
import { radicalShorthands, radicals } from "../plugins/radicals/index.js";
import { screenReader } from "../plugins/screen-reader/index.js";
import { scripts } from "../plugins/scripts/index.js";
import { spacing } from "../plugins/spacing/index.js";
import { sumShorthands, sums } from "../plugins/sums/index.js";
import { symbols } from "../plugins/symbols/index.js";
import { systems } from "../plugins/systems/index.js";
import { typing } from "../plugins/typing/index.js";
import { uprightNames } from "../plugins/upright-names/index.js";
import type { Shorthand } from "../shorthand.js";

// The `defaults` preset: every built-in plugin (`plugins/`), made with the
// same public `definePreset` plugin authors use (ADR 0029). A piece that
// touches two features is in the plugin that would be meaningless without
// it. Within a plugin, the item listed first wins; only catch-alls are marked
// `fallback` (ADR 0030). Each plugin is a folder, and one whose beads are
// drawn with classes has its stylesheet in `dom/`, named for the plugin
// (`dom/fractions.css`), and `dom/defaults.css` has them all.

/**
 * Gives a math input all of Bamboo's built-in features, such as typing, editing
 * keys, fractions, exponents, Greek letters and screen reader support. An input
 * uses it automatically when you don't give it a list of plugins.
 *
 * Call it yourself when you want to change a feature, or to add plugins of your
 * own beside the built-in ones. Its options are named after the plugins it
 * contains: `false` leaves a plugin out, `true` includes it, and an object is
 * passed to that plugin as its options.
 *
 * Every plugin is on to begin with except {@link bracketDepth}. Leaving out
 * `typing` is an error unless you also leave out `greek`, `radicals` and
 * `symbols`, which need it. {@link matrixResizing} and
 * {@link scrubbableDecimals} aren't included at all, so add those to the list
 * separately.
 *
 * Import `@bamboo-math/input/dom/defaults.css` for the styles. The input's help
 * screen lists what can be typed in the order structures, Greek letters,
 * symbols.
 *
 * @example
 * ```ts
 * import { defaults, matrixResizing } from "@bamboo-math/input";
 *
 * const plugins = [
 *   // No Greek letters, colored brackets, and `/` types a slash.
 *   defaults({
 *     greek: false,
 *     bracketDepth: true,
 *     fractions: { slashKey: false },
 *   }),
 *   // A plugin that isn't one of the defaults.
 *   matrixResizing(),
 * ];
 * ```
 */
export const defaults = definePreset(
  "defaults",
  [
    typing,
    editing,
    screenReader,
    fractions,
    scripts,
    radicals,
    sums,
    products,
    integrals,
    limits,
    matrices,
    systems,
    piecewiseFunctions,
    greek,
    symbols,
    uprightNames,
    spacing,
    names,
    parameters,
    bracketDepth,
    caretMatches,
  ],
  // Rainbow brackets are opt-in: `defaults({ bracketDepth: true })`.
  { bracketDepth: false },
);

/**
 * The type of the plugin list an input has when
 * it's given none, `[defaults()]`, from which the bead type names its
 * `overrides` accept are inferred.
 */
export type DefaultPlugins = readonly [ReturnType<typeof defaults>];

/**
 * The shorthands of the structures in `defaults()`: roots, sums, products, integrals,
 * limits and matrices.
 */
export const structureShorthands: readonly Shorthand[] = [
  ...radicalShorthands,
  ...sumShorthands,
  ...productShorthands,
  ...integralShorthands,
  ...limitShorthands,
  ...matrixShorthands,
];
