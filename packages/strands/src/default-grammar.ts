import { knownFunctions } from "@math-libraries/structs";
import { defineGrammarPiece, defineGrammarPreset } from "./grammar.js";
import { absoluteValueParselet } from "./parselets/absolute-value/index.js";
import {
  defaultBracketParselet,
  defineBracketParselet,
  type BracketParseletOptions,
} from "./parselets/bracket/index.js";
import { decimalParselet } from "./parselets/decimal/index.js";
import { factorialParselet } from "./parselets/factorial/index.js";
import { finiteSetParselet } from "./parselets/finite-set/index.js";
import { fractionParselet } from "./parselets/fraction/index.js";
import { implicitProductParselet } from "./parselets/implicit-product/index.js";
import {
  commaParselet,
  dotParselet,
  minusParselet,
  obelusParselet,
  plusMinusParselet,
  plusParselet,
  relationParselet,
  timesParselet,
} from "./parselets/infix-operator/index.js";
import { integerParselet } from "./parselets/integer/index.js";
import { leadingClosingBracketParselet } from "./parselets/leading-closing-bracket/index.js";
import { matrixParselet } from "./parselets/matrix/index.js";
import { missingLeftOperandParselet } from "./parselets/missing-left-operand/index.js";
import { mixedNumberParselet } from "./parselets/mixed-number/index.js";
import {
  defaultNameParselet,
  defineNameParselet,
  type NameParseletOptions,
} from "./parselets/name/index.js";
import { radicalParselet } from "./parselets/radical/index.js";
import { scriptParselet } from "./parselets/script/index.js";
import { systemParselet } from "./parselets/system/index.js";
import { unaryMinusParselet } from "./parselets/unary-minus/index.js";
import { unaryPlusMinusParselet } from "./parselets/unary-plus-minus/index.js";
import { unmatchedClosingBracketParselet } from "./parselets/unmatched-closing-bracket/index.js";

// The built-in grammar pieces and the `defaultGrammar` preset, made with the
// same public exports grammar authors use. A piece is named for the way of
// writing it gives a meaning to; within a piece, the parselet listed first
// wins, and only catch-alls are marked `fallback`.

/** Numbers: decimals, integers and mixed numbers. */
export const numbersGrammar = defineGrammarPiece("numbers", () => ({
  parselets: [decimalParselet, integerParselet, mixedNumberParselet],
}));

/**
 * Names: what letters and the characters `π` and `∞` name (see
 * `defineNameParselet`). The `functions`, by default the `knownFunctions`,
 * are functions; `π`, `∞`, and `e` and `i` as the structs `Context` says,
 * are constants; and each of the `symbols` is one symbol, so its letters
 * group into one name. Any other letter is a symbol of its own, and letters
 * side by side multiply. The grammar's `names` are the functions and
 * symbols, so readers find the names it parses: how letters group into
 * names is the grammar's, and what a single letter means is the context's.
 */
export const namesGrammar = defineGrammarPiece(
  "names",
  (options?: NameParseletOptions) => ({
    parselets: [options ? defineNameParselet(options) : defaultNameParselet],
    names: {
      functions: options?.functions ?? knownFunctions,
      symbols: options?.symbols ?? [],
    },
  }),
);

/**
 * Operators: prefix, infix and postfix, and operands side by side as an
 * implicit product (a catch-all, tried after every other parselet).
 */
export const operatorsGrammar = defineGrammarPiece("operators", () => ({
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

/**
 * Brackets: groupings, tuples, intervals, finite sets and absolute values,
 * and brackets without their partner.
 */
export const bracketsGrammar = defineGrammarPiece(
  "brackets",
  (options?: BracketParseletOptions) => ({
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

/** Fraction beads, as division. */
export const fractionsGrammar = defineGrammarPiece("fractions", () => ({
  beadTypes: ["fraction"],
  parselets: [fractionParselet],
}));

/** Script beads: powers, and subscripts as part of a symbol's name. */
export const scriptsGrammar = defineGrammarPiece("scripts", () => ({
  beadTypes: ["subsup"],
  parselets: [scriptParselet],
}));

/** Radical beads: square roots and nth roots. */
export const radicalsGrammar = defineGrammarPiece("radicals", () => ({
  beadTypes: ["radical"],
  parselets: [radicalParselet],
}));

/** Matrix beads. */
export const matricesGrammar = defineGrammarPiece("matrices", () => ({
  beadTypes: ["matrix"],
  parselets: [matrixParselet],
}));

/** System beads: systems of equations. */
export const systemsGrammar = defineGrammarPiece("systems", () => ({
  beadTypes: ["system"],
  parselets: [systemParselet],
}));

/**
 * Every built-in grammar piece: what an input parses with when it's given no
 * grammar. A sum, integral, limit or piecewise bead is `unsupported`, as
 * every bead type no piece claims is, until structs has kinds for them. Each
 * can be turned off or configured through its options, as in
 * `defaultGrammar({ names: { symbols: ["cost"] } })`.
 */
export const defaultGrammar = defineGrammarPreset("defaultGrammar", [
  numbersGrammar,
  namesGrammar,
  operatorsGrammar,
  bracketsGrammar,
  fractionsGrammar,
  scriptsGrammar,
  radicalsGrammar,
  matricesGrammar,
  systemsGrammar,
]);
