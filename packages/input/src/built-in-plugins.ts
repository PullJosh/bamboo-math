import {
  absoluteValueParselet,
  commaParselet,
  decimalParselet,
  defaultBracketParselet,
  defaultLetterParselet,
  defineBracketParselet,
  defineLetterParselet,
  defineUnsupportedBeadParselet,
  dotParselet,
  factorialParselet,
  finiteSetParselet,
  fractionParselet,
  implicitProductParselet,
  infinityParselet,
  integerParselet,
  leadingClosingBracketParselet,
  matrixParselet,
  minusParselet,
  missingLeftOperandParselet,
  mixedNumberParselet,
  obelusParselet,
  plusMinusParselet,
  plusParselet,
  radicalParselet,
  relationParselet,
  scriptParselet,
  systemParselet,
  timesParselet,
  unaryMinusParselet,
  unaryPlusMinusParselet,
  unmatchedClosingBracketParselet,
  type BracketParseletOptions,
  type LetterParseletOptions,
} from "@math-libraries/beads";
import {
  charBead,
  fractionBead,
  integralBead,
  limitBead,
  matrixBead,
  piecewiseBead,
  radicalBead,
  subsupBead,
  sumBead,
  systemBead,
} from "./built-in-beads.js";
import {
  greekShorthands,
  integralShorthands,
  limitShorthands,
  matrixShorthands,
  radicalShorthands,
  sumShorthands,
  symbolShorthands,
} from "./default-shorthands.js";
import { chunkKeyHandlers } from "./key-handlers/chunk.js";
import { clipboardKeyHandlers } from "./key-handlers/clipboard.js";
import { deleteKeyHandlers } from "./key-handlers/delete.js";
import {
  defineSlashFraction,
  slashFraction,
  type NumeratorRule,
} from "./key-handlers/fraction.js";
import { moveKeyHandlers } from "./key-handlers/move.js";
import { reviewKeyHandlers } from "./key-handlers/review.js";
import { scriptKeyHandlers } from "./key-handlers/scripts.js";
import { selectAll } from "./key-handlers/select-all.js";
import { slotArrayKeyHandlers } from "./key-handlers/slot-arrays.js";
import { tabKeyHandler } from "./key-handlers/tab.js";
import { asteriskDot, typeCharacter } from "./key-handlers/type.js";
import { undoKeyHandlers } from "./key-handlers/undo.js";
import { definePlugin, definePreset } from "./plugin.js";
import {
  defaultFunctionNameReader,
  defaultFunctionNames,
  defineFunctionNames,
  mixedNumberReader,
  negativeReader,
  numberReader,
} from "./run-readers.js";

// The built-in plugins: every built-in feature, made with the same public
// `definePlugin` and `definePreset` plugin authors use (ADR 0029), and put
// together in the `defaults` preset. A piece that touches two features is in
// the plugin that would be meaningless without it. Within a plugin, the item
// listed first wins; only catch-alls are marked `fallback` (ADR 0030).
// Each plugin whose beads are drawn with classes has its stylesheet in
// `dom/`, named for it (`fractions.css`, `piecewise-functions.css`), and
// `defaults.css` has them all.

/**
 * Typing: the char bead, typing a character (a catch-all, tried after every
 * other key handler), and `*` typing `⋅`.
 */
export const typing = definePlugin("typing", () => ({
  beads: [charBead],
  keyHandlers: [asteriskDot, { ...typeCharacter, fallback: true }],
}));

/**
 * Editing: moving and selecting, by chunk too, deleting, undo and redo,
 * select all, the clipboard, Tab between slots, and adding items to slot
 * arrays.
 */
export const editing = definePlugin("editing", () => ({
  keyHandlers: [
    ...moveKeyHandlers,
    ...chunkKeyHandlers,
    ...undoKeyHandlers,
    selectAll,
    ...clipboardKeyHandlers,
    tabKeyHandler,
    ...slotArrayKeyHandlers,
    ...deleteKeyHandlers,
  ],
}));

/** The screen reader's review commands, verbosity and the help screen. */
export const screenReader = definePlugin("screenReader", () => ({
  keyHandlers: reviewKeyHandlers,
}));

/**
 * Numbers: decimals and integers, negative numbers, and mixed numbers, which
 * need `fractions` to ever match.
 */
export const numbers = definePlugin("numbers", () => ({
  parselets: [decimalParselet, integerParselet, mixedNumberParselet],
  runReaders: [mixedNumberReader, numberReader, negativeReader],
}));

/** What the `letters` plugin takes. */
export interface LettersOptions extends LetterParseletOptions {
  /**
   * The function names read aloud, each typed name with how it's said. By
   * default, `defaultFunctionNames`.
   */
  functionNames?: Readonly<Record<string, string>>;
}

/**
 * Letters: each a symbol, or a constant as `constants` says, and function
 * names, parsed and read aloud. A multi-letter name in `symbolNames` is one
 * symbol, both parsed and read aloud as one.
 */
export const letters = definePlugin("letters", (options?: LettersOptions) => {
  if (!options) {
    return {
      parselets: [defaultLetterParselet],
      runReaders: [defaultFunctionNameReader],
    };
  }
  const { functionNames = defaultFunctionNames, ...letterOptions } = options;
  return {
    parselets: [defineLetterParselet(letterOptions)],
    runReaders: [defineFunctionNames(functionNames, letterOptions)],
  };
});

/** Greek letters, typed by name, such as `alpha` for α. */
export const greek = definePlugin("greek", () => ({
  shorthands: greekShorthands,
  requires: ["typing"],
}));

/** Symbols: `inf` for ∞, `<=` for ≤ and so on, and parsing ∞. */
export const symbols = definePlugin("symbols", () => ({
  shorthands: symbolShorthands,
  parselets: [infinityParselet],
  requires: ["typing"],
}));

/**
 * Operators: prefix, infix and postfix, and operands side by side as an
 * implicit product (a catch-all, tried after every other parselet).
 */
export const operators = definePlugin("operators", () => ({
  parselets: [
    missingLeftOperandParselet,
    unaryMinusParselet,
    unaryPlusMinusParselet,
    plusParselet,
    minusParselet,
    plusMinusParselet,
    timesParselet,
    dotParselet,
    obelusParselet,
    relationParselet,
    commaParselet,
    factorialParselet,
    { ...implicitProductParselet, fallback: true },
  ],
}));

/** What the `brackets` plugin takes. */
export type BracketsOptions = BracketParseletOptions;

/**
 * Brackets: groupings, tuples, intervals, finite sets and absolute values,
 * and brackets without their partner.
 */
export const brackets = definePlugin(
  "brackets",
  (options?: BracketsOptions) => ({
    parselets: [
      // Braces are finite sets, tried before other brackets.
      finiteSetParselet,
      options ? defineBracketParselet(options) : defaultBracketParselet,
      absoluteValueParselet,
      leadingClosingBracketParselet,
      unmatchedClosingBracketParselet,
    ],
  }),
);

/** What the `fractions` plugin takes. */
export interface FractionsOptions {
  /** Whether `/` makes a fraction. `true` by default. */
  slashKey?: boolean;
  /**
   * What `/` puts in the numerator when nothing is selected. By default,
   * `defaultNumerator`.
   */
  numerator?: NumeratorRule;
}

/** Fractions, made with `/`. */
export const fractions = definePlugin(
  "fractions",
  ({ slashKey = true, numerator }: FractionsOptions = {}) => ({
    beads: [fractionBead],
    stylesheet: "--math-plugin-fractions",
    keyHandlers: !slashKey
      ? []
      : [numerator ? defineSlashFraction({ numerator }) : slashFraction],
    parselets: [fractionParselet],
  }),
);

/** Superscripts and subscripts, made with `^` and `_`. */
export const scripts = definePlugin("scripts", () => ({
  beads: [subsupBead],
  stylesheet: "--math-plugin-scripts",
  keyHandlers: scriptKeyHandlers,
  parselets: [scriptParselet],
}));

/** Roots: `sqrt`, `cbrt`, whose index is a typed 3, and `root`. */
export const radicals = definePlugin("radicals", () => ({
  beads: [radicalBead],
  stylesheet: "--math-plugin-radicals",
  shorthands: radicalShorthands,
  parselets: [radicalParselet],
  requires: ["typing"],
}));

/** Matrices: `matrix` and `[]`. */
export const matrices = definePlugin("matrices", () => ({
  beads: [matrixBead],
  stylesheet: "--math-plugin-matrices",
  shorthands: matrixShorthands,
  parselets: [matrixParselet],
}));

/** Systems of equations. */
export const systems = definePlugin("systems", () => ({
  beads: [systemBead],
  stylesheet: "--math-plugin-systems",
  parselets: [systemParselet],
}));

/** Piecewise functions, which parse as unsupported for now. */
export const piecewiseFunctions = definePlugin("piecewiseFunctions", () => ({
  beads: [piecewiseBead],
  stylesheet: "--math-plugin-piecewise-functions",
  parselets: [defineUnsupportedBeadParselet(piecewiseBead)],
}));

/** Sums, with `sum`, which parse as unsupported for now. */
export const sums = definePlugin("sums", () => ({
  beads: [sumBead],
  stylesheet: "--math-plugin-sums",
  shorthands: sumShorthands,
  parselets: [defineUnsupportedBeadParselet(sumBead)],
}));

/** Integrals, with `int`, which parse as unsupported for now. */
export const integrals = definePlugin("integrals", () => ({
  beads: [integralBead],
  stylesheet: "--math-plugin-integrals",
  shorthands: integralShorthands,
  parselets: [defineUnsupportedBeadParselet(integralBead)],
}));

/** Limits, with `lim`, which parse as unsupported for now. */
export const limits = definePlugin("limits", () => ({
  beads: [limitBead],
  stylesheet: "--math-plugin-limits",
  shorthands: limitShorthands,
  parselets: [defineUnsupportedBeadParselet(limitBead)],
}));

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
