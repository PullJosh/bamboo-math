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
 * The preset of every built-in plugin, which an
 * input uses when it's given no plugins.
 *
 * Its options take each plugin by name: `false` leaves it out, `true` keeps
 * it as it is, and an object configures it. Every plugin is on except
 * `bracketDepth`. `greek`, `radicals` and `symbols` need `typing`, so
 * leaving out `typing` is an error unless those are left out too.
 *
 * The help screen lists the plugins' shortcuts in this order: structures,
 * then Greek letters, then symbols. Its stylesheet is
 * `@bamboo-math/input/dom/defaults.css`.
 *
 * @example
 * ```ts
 * import { defaults } from "@bamboo-math/input";
 *
 * const plugins = [defaults({ greek: false, bracketDepth: true })];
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
