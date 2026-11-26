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
import { radicalShorthands, radicals } from "../plugins/radicals/index.js";
import { screenReader } from "../plugins/screen-reader/index.js";
import { scripts } from "../plugins/scripts/index.js";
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
 * Every built-in plugin: what `createInput` uses when it's given no plugins.
 * Each can be turned off or configured through its options, as in
 * `defaults({ greek: false, fractions: { slashKey: false } })`. Bracket
 * depth is off unless it's turned on: `defaults({ bracketDepth: true })`. The help
 * screen lists shortcuts in this order: structures, then Greek letters, then
 * symbols.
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
    integrals,
    limits,
    matrices,
    systems,
    piecewiseFunctions,
    greek,
    symbols,
    uprightNames,
    names,
    parameters,
    bracketDepth,
    caretMatches,
  ],
  // Rainbow brackets are opt-in: `defaults({ bracketDepth: true })`.
  { bracketDepth: false },
);

/**
 * The plugins of an input given none, `[defaults()]`, as a type: what the
 * keys of its `overrides` are inferred from.
 */
export type DefaultPlugins = readonly [ReturnType<typeof defaults>];

/**
 * The shorthands of the structures in `defaults()`: roots, sums, integrals,
 * limits and matrices.
 */
export const structureShorthands: readonly Shorthand[] = [
  ...radicalShorthands,
  ...sumShorthands,
  ...integralShorthands,
  ...limitShorthands,
  ...matrixShorthands,
];
