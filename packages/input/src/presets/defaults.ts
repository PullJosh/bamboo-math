import { definePreset } from "../plugin.js";
import { brackets } from "../plugins/brackets.js";
import { editing } from "../plugins/editing.js";
import { fractions } from "../plugins/fractions.js";
import { greek } from "../plugins/greek.js";
import { integralShorthands, integrals } from "../plugins/integrals.js";
import { letters } from "../plugins/letters.js";
import { limitShorthands, limits } from "../plugins/limits.js";
import { matrices, matrixShorthands } from "../plugins/matrices.js";
import { numbers } from "../plugins/numbers.js";
import { operators } from "../plugins/operators.js";
import { piecewiseFunctions } from "../plugins/piecewise-functions.js";
import { radicalShorthands, radicals } from "../plugins/radicals.js";
import { screenReader } from "../plugins/screen-reader.js";
import { scripts } from "../plugins/scripts.js";
import { sumShorthands, sums } from "../plugins/sums.js";
import { symbols } from "../plugins/symbols.js";
import { systems } from "../plugins/systems.js";
import { typing } from "../plugins/typing.js";
import type { Shorthand } from "../shorthand.js";

// The `defaults` preset: every built-in plugin (`plugins/`), made with the
// same public `definePreset` plugin authors use (ADR 0029). A piece that
// touches two features is in the plugin that would be meaningless without
// it. Within a plugin, the item listed first wins; only catch-alls are marked
// `fallback` (ADR 0030). Each plugin whose beads are drawn with classes has
// its stylesheet beside it (`plugins/fractions.css`), and `dom/defaults.css`
// has them all.

/**
 * Every built-in plugin: what `createInput` uses when it's given no plugins.
 * Each can be turned off or configured through its options, as in
 * `defaults({ greek: false, fractions: { slashKey: false } })`. The help
 * screen lists shortcuts in this order: structures, then Greek letters, then
 * symbols.
 */
export const defaults = definePreset("defaults", [
  typing,
  editing,
  screenReader,
  numbers,
  letters,
  operators,
  brackets,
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
]);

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
