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

/**
 * AI-GENERATED DESCRIPTION: The grammar piece for numbers written in
 * digits: integers, decimals and mixed numbers.
 */
export const numbersGrammar = defineGrammarPiece("numbers", () => ({
  parselets: [decimalParselet, integerParselet, mixedNumberParselet],
}));

/**
 * AI-GENERATED DESCRIPTION: The grammar piece for letters, `π` and `∞`:
 * symbols, constants and function calls. Each letter is a symbol of its
 * own, and letters side by side multiply. `π` is pi and `∞` is infinity.
 * `e` and `i` are constants unless the structs `Context` says otherwise.
 *
 * Function names come from the context's `functions`, found anywhere in a
 * run of letters, longest first, so `xsinx` is x·sin(x). A function whose
 * parentheses are optional takes its argument with or without them
 * (`sin 2x + 1` is sin(2x) + 1); one whose parentheses are required, such
 * as a user's `f`, is called only when they follow it.
 *
 * The `symbols` option lists multi-letter names that are one symbol, such
 * as `"speed"`. It's also added to the grammar's `names`, so that other
 * readers of runs of letters find the same symbols.
 *
 * @example
 * ```ts
 * import { namesGrammar, resolveGrammar } from "@math-libraries/strands";
 *
 * const grammar = resolveGrammar([namesGrammar({ symbols: ["cost"] })]);
 * grammar.names.symbols; // → ["cost"]
 * ```
 */
export const namesGrammar = defineGrammarPiece(
  "names",
  (options?: NameParseletOptions) => ({
    parselets: [options ? defineNameParselet(options) : defaultNameParselet],
    names: { symbols: options?.symbols ?? [] },
  }),
);

/**
 * AI-GENERATED DESCRIPTION: The grammar piece for operators: a leading `−`
 * or `±`; `+`, `−`, `±`, `×`, `·`, `÷`, relations and commas between
 * operands; `!` after an operand; and operands side by side as an implicit
 * product. The implicit product is a fallback, tried after every other
 * parselet in the grammar.
 */
export const operatorsGrammar = defineGrammarPiece("operators", () => ({
  parselets: [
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
 * AI-GENERATED DESCRIPTION: The grammar piece for brackets and bars:
 * grouping, tuples, intervals, finite sets and absolute values, plus the
 * issues for brackets without a partner. Braces are finite sets. The
 * `roundPair` option says what two values in parentheses, as in `(a, b)`,
 * mean: a point (`"tuple"`, the default) or an open `"interval"`.
 *
 * @example
 * ```ts
 * import { defaultGrammar } from "@math-libraries/strands";
 *
 * // Read `(a, b)` as an open interval rather than a point.
 * defaultGrammar({ brackets: { roundPair: "interval" } });
 * ```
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

/**
 * AI-GENERATED DESCRIPTION: The grammar piece for {@link fraction} beads,
 * read as rationals or divisions. It claims the `fraction` bead type.
 */
export const fractionsGrammar = defineGrammarPiece("fractions", () => ({
  beadTypes: ["fraction"],
  parselets: [fractionParselet],
}));

/**
 * AI-GENERATED DESCRIPTION: The grammar piece for {@link subsup} beads:
 * superscripts as powers, and subscripts as part of a symbol. It claims the
 * `subsup` bead type.
 */
export const scriptsGrammar = defineGrammarPiece("scripts", () => ({
  beadTypes: ["subsup"],
  parselets: [scriptParselet],
}));

/**
 * AI-GENERATED DESCRIPTION: The grammar piece for {@link radical} beads,
 * read as square roots and nth roots. It claims the `radical` bead type.
 */
export const radicalsGrammar = defineGrammarPiece("radicals", () => ({
  beadTypes: ["radical"],
  parselets: [radicalParselet],
}));

/**
 * AI-GENERATED DESCRIPTION: The grammar piece for {@link matrix} beads. It
 * claims the `matrix` bead type.
 */
export const matricesGrammar = defineGrammarPiece("matrices", () => ({
  beadTypes: ["matrix"],
  parselets: [matrixParselet],
}));

/**
 * AI-GENERATED DESCRIPTION: The grammar piece for {@link system} beads,
 * read as systems of equations. It claims the `system` bead type.
 */
export const systemsGrammar = defineGrammarPiece("systems", () => ({
  beadTypes: ["system"],
  parselets: [systemParselet],
}));

/**
 * AI-GENERATED DESCRIPTION: The grammar preset with every built-in grammar
 * piece, which an input parses with when it isn't given a grammar. Pass
 * `false` for a piece to leave it out, or an object to configure it.
 *
 * Sum, integral, limit and piecewise beads aren't read by any built-in
 * piece yet, so they are reported as `unsupported`.
 *
 * @example
 * ```ts
 * import { defaultGrammar, resolveGrammar } from "@math-libraries/strands";
 *
 * const grammar = resolveGrammar([
 *   defaultGrammar({ matrices: false, names: { symbols: ["cost"] } }),
 * ]);
 * ```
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
