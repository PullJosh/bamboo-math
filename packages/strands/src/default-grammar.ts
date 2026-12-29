import { defineGrammarPiece, defineGrammarPreset } from "./grammar.js";
import { absoluteValueParselet } from "./syntax/absolute-value/parse.js";
import {
  defaultBracketParselet,
  defineBracketParselet,
  type BracketParseletOptions,
} from "./syntax/bracket/parse.js";
import { decimalParselet } from "./syntax/decimal/parse.js";
import { factorialParselet } from "./syntax/factorial/parse.js";
import { finiteSetParselet } from "./syntax/finite-set/parse.js";
import { fractionParselet } from "./syntax/fraction/parse.js";
import { implicitProductParselet } from "./syntax/implicit-product/parse.js";
import {
  commaParselet,
  dotParselet,
  minusParselet,
  obelusParselet,
  plusMinusParselet,
  plusParselet,
  relationParselet,
  timesParselet,
} from "./syntax/infix-operator/parse.js";
import { integerParselet } from "./syntax/integer/parse.js";
import { integralWriter } from "./syntax/integral/write.js";
import { integralParselet } from "./syntax/integral/parse.js";
import { leadingClosingBracketParselet } from "./syntax/leading-closing-bracket/parse.js";
import { matrixParselet } from "./syntax/matrix/parse.js";
import { mixedNumberParselet } from "./syntax/mixed-number/parse.js";
import {
  defaultNameParselet,
  defineNameParselet,
  type NameParseletOptions,
} from "./syntax/name/parse.js";
import { piecewiseParselet } from "./syntax/piecewise/parse.js";
import { piecewiseWriter } from "./syntax/piecewise/write.js";
import { radicalParselet } from "./syntax/radical/parse.js";
import { scriptParselet } from "./syntax/script/parse.js";
import { systemParselet } from "./syntax/system/parse.js";
import { unaryMinusParselet } from "./syntax/unary-minus/parse.js";
import { unaryPlusMinusParselet } from "./syntax/unary-plus-minus/parse.js";
import { unmatchedClosingBracketParselet } from "./syntax/unmatched-closing-bracket/parse.js";
import {
  absoluteValueWriter,
  signWriter,
} from "./syntax/absolute-value/write.js";
import { tupleWriter } from "./syntax/bracket/write.js";
import { approximateWriter, decimalWriter } from "./syntax/decimal/write.js";
import {
  derivativeWriter,
  functionDerivativeWriter,
} from "./syntax/derivative/write.js";
import { factorialWriter } from "./syntax/factorial/write.js";
import { finiteSetWriter } from "./syntax/finite-set/write.js";
import { intervalWriter } from "./syntax/interval/write.js";
import { lambdaWriter } from "./syntax/lambda/write.js";
import { limitWriter } from "./syntax/limit/write.js";
import { logicWriters } from "./syntax/logic/write.js";
import { matrixWriter, vectorWriter } from "./syntax/matrix/write.js";
import { setBuilderWriter } from "./syntax/set-builder/write.js";
import { setOperatorWriter } from "./syntax/set-operator/write.js";
import {
  productParselet,
  summationParselet,
} from "./syntax/summation/parse.js";
import { productWriter, summationWriter } from "./syntax/summation/write.js";
import { systemWriter } from "./syntax/system/write.js";
import { fractionWriter } from "./syntax/fraction/write.js";
import { infixOperatorWriters } from "./syntax/infix-operator/write.js";
import { integerWriter } from "./syntax/integer/write.js";
import {
  improperFractionWriter,
  mixedNumberWriter,
} from "./syntax/mixed-number/write.js";
import { nameWriters } from "./syntax/name/write.js";
import { rootWriter } from "./syntax/radical/write.js";
import { powerWriter } from "./syntax/script/write.js";
import { negateWriter } from "./syntax/unary-minus/write.js";
import { plusMinusWriter } from "./syntax/unary-plus-minus/write.js";

// The built-in grammar pieces and the `defaultGrammar` preset, made with the
// same public exports grammar authors use. A piece is named for the way of
// writing it gives a meaning to; within a piece, the parselet listed first
// wins, and only catch-alls are marked `fallback`.

/** Options for {@link numbersGrammar}. */
export interface NumbersGrammarOptions {
  /**
   * Whether digits followed by a fraction of digits, such as 3½, are a mixed
   * number, 3 + ½. With `false` they're a product, 3 · ½, like any other
   * operands side by side.
   *
   * @defaultValue `true`
   */
  mixedNumbers?: boolean;
}

/**
 * The grammar piece for numbers written in
 * digits: integers, decimals and mixed numbers.
 *
 * With `mixedNumbers: false`, 3½ is the product of 3 and ½, and
 * {@link writeStrand} writes a mixed number as an improper fraction, 7/2, so
 * that it reads back as the same value.
 *
 * @example
 * ```ts
 * import { defaultGrammar } from "@bamboo-math/strands";
 *
 * // Read 3½ as 3 times ½ rather than as a mixed number.
 * defaultGrammar({ numbers: { mixedNumbers: false } });
 * ```
 */
export const numbersGrammar = defineGrammarPiece(
  "numbers",
  ({ mixedNumbers = true }: NumbersGrammarOptions = {}) => ({
    parselets: [
      decimalParselet,
      integerParselet,
      ...(mixedNumbers ? [mixedNumberParselet] : []),
    ],
    writers: [
      integerWriter,
      decimalWriter,
      mixedNumbers ? mixedNumberWriter : improperFractionWriter,
      approximateWriter,
    ],
  }),
);

/**
 * The grammar piece for letters, `π` and `∞`:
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
 * import { namesGrammar, resolveGrammar } from "@bamboo-math/strands";
 *
 * const grammar = resolveGrammar([namesGrammar({ symbols: ["cost"] })]);
 * grammar.names.symbols; // → ["cost"]
 * ```
 */
export const namesGrammar = defineGrammarPiece(
  "names",
  (options?: NameParseletOptions) => ({
    parselets: [options ? defineNameParselet(options) : defaultNameParselet],
    writers: nameWriters,
    names: { symbols: options?.symbols ?? [] },
  }),
);

/**
 * The grammar piece for operators: a leading `−`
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
  writers: [
    ...infixOperatorWriters,
    negateWriter,
    plusMinusWriter,
    factorialWriter,
    setOperatorWriter,
    ...logicWriters,
    lambdaWriter,
  ],
}));

/**
 * The grammar piece for brackets and bars:
 * grouping, tuples, intervals, finite sets and absolute values, plus the
 * issues for brackets without a partner. Braces are finite sets. The
 * `roundPair` option says what two values in parentheses, as in `(a, b)`,
 * mean: a point (`"tuple"`, the default) or an open `"interval"`.
 *
 * @example
 * ```ts
 * import { defaultGrammar } from "@bamboo-math/strands";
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
    writers: [
      tupleWriter,
      absoluteValueWriter,
      signWriter,
      intervalWriter,
      finiteSetWriter,
      setBuilderWriter,
    ],
  }),
);

/**
 * The grammar piece for {@link fraction} beads,
 * read as rationals or divisions. It claims the `fraction` bead type.
 */
export const fractionsGrammar = defineGrammarPiece("fractions", () => ({
  beadTypes: ["fraction"],
  parselets: [fractionParselet],
  writers: [fractionWriter],
}));

/**
 * The grammar piece for {@link subsup} beads:
 * superscripts as powers, and subscripts as part of a symbol. It claims the
 * `subsup` bead type.
 */
export const scriptsGrammar = defineGrammarPiece("scripts", () => ({
  beadTypes: ["subsup"],
  parselets: [scriptParselet],
  writers: [powerWriter],
}));

/**
 * The grammar piece for {@link radical} beads,
 * read as square roots and nth roots. It claims the `radical` bead type.
 */
export const radicalsGrammar = defineGrammarPiece("radicals", () => ({
  beadTypes: ["radical"],
  parselets: [radicalParselet],
  writers: [rootWriter],
}));

/**
 * The grammar piece for {@link matrix} beads. It
 * claims the `matrix` bead type. It also writes vectors, as matrices with
 * one row or one column, which is how they read back.
 */
export const matricesGrammar = defineGrammarPiece("matrices", () => ({
  beadTypes: ["matrix"],
  parselets: [matrixParselet],
  writers: [matrixWriter, vectorWriter],
}));

/**
 * The grammar piece for {@link system} beads,
 * read as systems of equations. It claims the `system` bead type.
 */
export const systemsGrammar = defineGrammarPiece("systems", () => ({
  beadTypes: ["system"],
  parselets: [systemParselet],
  writers: [systemWriter],
}));

/**
 * The grammar piece for {@link piecewise} beads,
 * read as a value given by cases. It claims the `piecewise` bead type.
 *
 * Each case's condition must be one, such as `x < 0` or `0 < x < 2`, and
 * anything else there is a `notACondition` issue. The `otherwise` slot, when
 * the bead has one, is the value where no case applies.
 */
export const piecewiseGrammar = defineGrammarPiece("piecewise", () => ({
  beadTypes: ["piecewise"],
  parselets: [piecewiseParselet],
  writers: [piecewiseWriter],
}));

/**
 * The grammar piece for {@link integral} beads,
 * read with the integrand and differential after them as integrals:
 * indefinite without bounds, and definite with both. It claims the
 * `integral` bead type.
 *
 * The differential is a `d` and a letter, and the integrand is what's
 * written before it, across `+` and `−`, so `∫ x² + 1 dx + 3` is
 * `(∫ (x² + 1) dx) + 3`, and `∫ sin x dx` is the integral of `sin x`.
 * Anything after the differential multiplies the integral: `∫ x dx y` is
 * `(∫ x dx)·y`. The differential may also end a fraction's numerator, as in
 * `∫ dx/x` written as a fraction, and the integral ends with that fraction.
 * Written first, as in `∫ dx e^(−x²)`, its integrand is the product after
 * it, up to a `+`, `−` or another `∫`.
 *
 * Of several differentials in one product, the rightmost wins, so `∫ d dt`
 * is the integral of the symbol `d`. Integrals nest from the inside out:
 * `∫∫ xy dx dy` is `∫ (∫ xy dx) dy`.
 *
 * The variable is a symbol in the integrand whatever its letter means outside
 * the integral, so `∫ e de` is the integral of the symbol `e`.
 *
 * An integral with no differential is a `missingDifferential` issue. One
 * with only one bound, or written in a way not read yet, such as
 * `∫∫ dx dy f`, is `unsupported`.
 *
 * Its writer writes an integral the same way: the sign with its bounds, the
 * integrand, bracketed only where it binds looser than a sum, and the
 * differential, so what it writes reads back as the same integral.
 */
export const integralsGrammar = defineGrammarPiece("integrals", () => ({
  beadTypes: ["integral"],
  parselets: [integralParselet],
  writers: [integralWriter],
}));

/**
 * The grammar piece for {@link sum} beads, read
 * with the product after them as sums in sigma notation. It claims the `sum`
 * bead type.
 *
 * Below the sign is the index and its first value, as in `n=1`, and above
 * it the last value. The summand ends before a `+`, `−`, relation or comma,
 * so `∑ n² + n` is `(∑ n²) + n`, whose last `n` isn't the index. Brackets
 * take in more: `∑ (n² + n)`.
 *
 * The index is a symbol in the summand whatever its letter means outside the
 * sum, so `i` is the index in `∑_{i=1}^n i²`, not the imaginary unit.
 *
 * Anything else below the sign, or a limit left out, is `unsupported`.
 */
export const sumsGrammar = defineGrammarPiece("sums", () => ({
  beadTypes: ["sum"],
  parselets: [summationParselet],
  writers: [summationWriter],
}));

/**
 * The grammar piece for {@link product} beads, read
 * with the product after them as products over an index. It claims the
 * `product` bead type.
 *
 * It reads `∏` as {@link sumsGrammar} reads `∑`: the index and its first
 * value below the sign, its last above, and factors that end before a `+`,
 * `−`, relation or comma, so `∏ n + 1` is `(∏ n) + 1`.
 */
export const productsGrammar = defineGrammarPiece("products", () => ({
  beadTypes: ["product"],
  parselets: [productParselet],
  writers: [productWriter],
}));

/**
 * The grammar piece that writes limits as
 * {@link limit} beads, `lim_{x→0} sin x/x`. It has no parselet yet, so a
 * limit bead still reads back as `unsupported`, and it claims no bead type.
 */
export const limitsGrammar = defineGrammarPiece("limits", () => ({
  writers: [limitWriter],
}));

/**
 * The grammar piece that writes derivatives:
 * `d/dx x³` and `d²/dx² y` as an operator, `dy/dx` as one fraction, `y′`
 * with primes, as each one's style records, and the derivative of a
 * function as `f′`, so that `f′(x)` is its call. It has no parselet yet:
 * the fractions read back as quotients, and primes aren't read.
 */
export const derivativesGrammar = defineGrammarPiece("derivatives", () => ({
  writers: [derivativeWriter, functionDerivativeWriter],
}));

/**
 * The grammar preset with every built-in grammar
 * piece, which an input parses with when it isn't given a grammar. Pass
 * `false` for a piece to leave it out, or an object to configure it.
 *
 * Limit beads aren't read by any built-in piece yet, so they are reported
 * as `unsupported`. The limits piece only writes them.
 *
 * @example
 * ```ts
 * import { defaultGrammar, resolveGrammar } from "@bamboo-math/strands";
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
  piecewiseGrammar,
  integralsGrammar,
  sumsGrammar,
  productsGrammar,
  limitsGrammar,
  derivativesGrammar,
]);
