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

/**
 * Configures how the parser understands numbers. Pass it to
 * {@link numbersGrammar}, or as the `numbers` option of {@link defaultGrammar}.
 */
export interface NumbersGrammarOptions {
  /**
   * What a whole number followed by a fraction, such as 3½, means. With `true`
   * it's a mixed number, 3 + ½. With `false` it's a product, 3 · ½, just as
   * `2x` is 2 times `x`.
   *
   * Only a fraction of whole numbers can be part of a mixed number. Something
   * like 3 followed by x/2 is always a product.
   *
   * @defaultValue `true`
   */
  mixedNumbers?: boolean;
}

/**
 * Teaches the parser to understand numbers written in digits: whole numbers
 * such as 12, decimals such as 1.5, and mixed numbers such as 3½.
 * {@link defaultGrammar} already includes it, so most people only use its
 * `mixedNumbers` setting, as in the example.
 *
 * By default, 3½ means 3 + ½. With `mixedNumbers: false`, it means 3 times ½.
 * That setting also affects {@link writeStrand}, which turns math back into
 * what a person would type. It then writes the number 3½ as 7/2, because "3½"
 * would no longer mean the same value.
 *
 * @example
 * ```ts
 * import { defaultGrammar } from "@bamboo-math/strands";
 *
 * // Treat 3½ as 3 times ½ instead of as a mixed number.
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
 * Teaches the parser what letters mean: variables such as `x`, function calls
 * such as `sin x`, and the constants `π`, `∞`, `e` and `i`. It's part of
 * {@link defaultGrammar}. Use its `symbols` option when your math has variables
 * with names longer than one letter.
 *
 * Normally each letter is a variable of its own, and letters side by side
 * multiply, so `xy` is `x` times `y`. With `symbols: ["cost"]`, the letters
 * `cost` are one variable instead.
 *
 * Function names are found anywhere in a run of letters, and the longest match
 * wins, so `xsinx` is x·sin(x). Which names are functions depends on the
 * `context` you pass to {@link parseStructs}. If you don't list any there,
 * common functions such as `sin` and `log` are recognized. A list of your own
 * replaces those.
 *
 * - Functions such as `sin` can be used with or without parentheses.
 *   `sin 2x + 1` means sin(2x) + 1.
 * - A function declared with `parenthesesRequired`, as you'd do for your own
 *   `f`, is only called when parentheses follow it. `f(x)` is a call, and `f x`
 *   is a product.
 * - `sin²x` means (sin x)², and `log₂ x` is the logarithm to base 2.
 *
 * `e` and `i` are Euler's number and the imaginary unit unless the context says
 * otherwise. Inside a sum, product or integral that uses one as its variable,
 * as in `∑_{i=1}^n i²`, it's an ordinary variable.
 *
 * @example
 * ```ts
 * import {
 *   chars,
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 *
 * const { parselets } = resolveGrammar([
 *   defaultGrammar({ names: { symbols: ["cost"] } }),
 * ]);
 *
 * parseStructs(chars("2cost"), parselets, {}).result;
 * // → 2 times the variable "cost"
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
 * Teaches the parser to understand arithmetic and comparisons: `+`, `−`, `±`,
 * `×`, `·`, `÷`, `!`, and relations such as `=` and `≤`. It also handles
 * commas, and multiplication without a sign, as in `2x`. {@link defaultGrammar}
 * includes it, and a grammar without it can't understand even `x+1`.
 *
 * A few details:
 *
 * - `-` works the same as `−`, and `*` the same as `×`.
 * - A comma between values makes a list, as in `1, 2`. Brackets around the
 *   list decide what it is, such as a point or a set.
 * - Two things side by side are multiplied only when no other rule in the
 *   grammar has a meaning for them. That's how 3½ can be a mixed number.
 *
 * The piece also lets {@link writeStrand} write unions, intersections and
 * differences of sets, `and`, `or` and `not`, and functions such as
 * `x ↦ x + 1`. The parser can't understand those yet.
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
 * Teaches the parser what brackets and absolute value bars mean. For example,
 * `(x+1)` groups a sum, `(1, 2)` is a point, `[0, 1)` is an interval, `{1, 2}`
 * is a set, and `|x|` is an absolute value. It's included in
 * {@link defaultGrammar}.
 *
 * People write `(a, b)` both for a point and for the interval between `a` and
 * `b` without its ends. It's a point by default. Set `roundPair` to
 * `"interval"` if that's what your users mean.
 *
 * A bracket or bar with no partner, as in `(1`, is reported as an
 * `unmatchedBracket` issue.
 *
 * The piece also lets {@link writeStrand} write sets such as `{k | k ∈ ℤ}`,
 * which the parser can't understand yet.
 *
 * @example
 * ```ts
 * import { defaultGrammar } from "@bamboo-math/strands";
 *
 * // Treat `(a, b)` as an open interval instead of a point.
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
 * Teaches the parser to understand fractions. It's one of the pieces that make
 * up {@link defaultGrammar}, so you only need it when you're assembling a
 * grammar yourself.
 *
 * A fraction of two whole numbers, such as ½, becomes a single exact number.
 * Any other fraction, such as x/2, becomes a division. So does a fraction with
 * a denominator of 0.
 *
 * If a grammar has no piece that handles fractions, any fraction in the math is
 * reported as an `unsupported` issue.
 *
 * @example
 * ```ts
 * import {
 *   fractionsGrammar,
 *   numbersGrammar,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 *
 * // A small grammar that understands numbers and fractions, and nothing else.
 * const grammar = resolveGrammar([numbersGrammar(), fractionsGrammar()]);
 * ```
 */
export const fractionsGrammar = defineGrammarPiece("fractions", () => ({
  beadTypes: ["fraction"],
  parselets: [fractionParselet],
  writers: [fractionWriter],
}));

/**
 * Teaches the parser to understand superscripts and subscripts. A superscript
 * is a power, as in x². A subscript is part of a variable's name, so x₁ and x₂
 * are two different variables. {@link defaultGrammar} includes this piece, so
 * you only add it yourself when building a smaller grammar.
 *
 * The two can be combined: x₁² is the variable x₁, squared.
 *
 * A subscript is only understood on a variable that doesn't already have one.
 * Anywhere else, as in 2₁, it's reported as an `unsupported` issue. Scripts on
 * function names, as in sin²x and log₂x, are handled by {@link namesGrammar}
 * instead.
 */
export const scriptsGrammar = defineGrammarPiece("scripts", () => ({
  beadTypes: ["subsup"],
  parselets: [scriptParselet],
  writers: [powerWriter],
}));

/**
 * Teaches the parser to understand roots. √x is a square root. An index in the
 * crook of the sign makes it another root, as the 3 does in the cube root ∛x.
 * You already have this piece if you use {@link defaultGrammar}.
 */
export const radicalsGrammar = defineGrammarPiece("radicals", () => ({
  beadTypes: ["radical"],
  parselets: [radicalParselet],
  writers: [rootWriter],
}));

/**
 * Lets the parser understand matrices. The math in each cell is parsed on its
 * own, and if any cell is incomplete, the matrix doesn't parse and the issues
 * point to that cell. {@link defaultGrammar} includes this piece. Pass it
 * `matrices: false` if your users shouldn't enter matrices.
 *
 * The piece also lets {@link writeStrand} write vectors. It writes a vector as
 * a matrix with one row or one column, so parsing the result gives you a matrix
 * rather than a vector.
 */
export const matricesGrammar = defineGrammarPiece("matrices", () => ({
  beadTypes: ["matrix"],
  parselets: [matrixParselet],
  writers: [matrixWriter, vectorWriter],
}));

/**
 * Teaches the parser to understand systems of equations, where several
 * equations are stacked in one group and must all be true. It comes with
 * {@link defaultGrammar}.
 *
 * Each line must be a relation: an equation such as `x + y = 3` or an
 * inequality such as `x < 2`. If a line is anything else, such as `2`, the
 * system is reported as a `notARelation` issue.
 */
export const systemsGrammar = defineGrammarPiece("systems", () => ({
  beadTypes: ["system"],
  parselets: [systemParselet],
  writers: [systemWriter],
}));

/**
 * Teaches the parser to understand piecewise functions, whose value depends on
 * which condition is true, such as "`x` if `x > 0`, and 0 otherwise". It's one
 * of the pieces in {@link defaultGrammar}.
 *
 * Each case needs a condition, such as `x < 0` or `0 < x < 2`. If something
 * else is written there, such as `2`, the whole piecewise function is reported
 * as a `notACondition` issue. The final "otherwise" value is optional.
 */
export const piecewiseGrammar = defineGrammarPiece("piecewise", () => ({
  beadTypes: ["piecewise"],
  parselets: [piecewiseParselet],
  writers: [piecewiseWriter],
}));

/**
 * Teaches the parser to understand integrals, such as `∫ x² dx`. An integral
 * can have no bounds, or both a lower and an upper one. {@link defaultGrammar}
 * includes this piece. The rest of this page explains how it decides which part
 * of the math is inside the integral.
 *
 * The `dx` marks where the integral ends. Everything between `∫` and `dx` is
 * integrated, including sums:
 *
 * - `∫ x² + 1 dx + 3` means (∫ (x² + 1) dx) + 3.
 * - `∫ x dx y` means (∫ x dx) · y.
 * - `∫∫ xy dx dy` means ∫ (∫ xy dx) dy. The inner integral takes the first
 *   differential.
 * - `∫ d dt` integrates the variable `d`. When one integral could end at
 *   several places, the last one wins.
 *
 * The `dx` can also be somewhere else:
 *
 * - At the end of a fraction's numerator, as in `dx/x` written as a fraction.
 *   The integral then ends with that fraction.
 * - Right after the `∫`, as in `∫ dx e^(−x²)`. The integral then covers the
 *   product after it, and stops at a `+`, a `−` or another `∫`.
 *
 * The letter after the `d` is always a variable inside the integral, even if it
 * normally means something else. In `∫ e de`, `e` isn't Euler's number.
 *
 * An integral with no `dx` is reported as a `missingDifferential` issue. One
 * with only a single bound is `unsupported`, and so are some other ways of
 * writing integrals, such as `∫∫ dx dy f`.
 *
 * {@link writeStrand} writes integrals in the first form, with the `dx` at the
 * end, so parsing what it writes gives the same integral.
 */
export const integralsGrammar = defineGrammarPiece("integrals", () => ({
  beadTypes: ["integral"],
  parselets: [integralParselet],
  writers: [integralWriter],
}));

/**
 * Teaches the parser to understand sums written with `∑`. For example, `∑` with
 * `n=1` below it and `5` above it, followed by `n²`, adds up the first five
 * squares. The piece is part of {@link defaultGrammar}.
 *
 * Both limits are required, and the lower one must give a variable its first
 * value, as `n=1` does. Anything else is reported as an `unsupported` issue.
 *
 * The sum covers the product right after the sign. It stops at a `+`, `−`,
 * relation or comma, so `∑ n² + n` means (∑ n²) + n. Use brackets to include
 * more: `∑ (n² + n)`.
 *
 * The variable below the sign is always an ordinary variable inside the sum,
 * even if its letter usually means something else. In `∑_{i=1}^n i²`, `i` isn't
 * the imaginary unit.
 */
export const sumsGrammar = defineGrammarPiece("sums", () => ({
  beadTypes: ["sum"],
  parselets: [summationParselet],
  writers: [summationWriter],
}));

/**
 * Teaches the parser to understand repeated products written with `∏`. For
 * example, `∏` with `n=1` below it and `5` above it, followed by `n`, is 1 · 2
 * · 3 · 4 · 5. It's one of the pieces in {@link defaultGrammar}. For ordinary
 * multiplication, such as `2 × 3`, see {@link operatorsGrammar}.
 *
 * The rules are the same as for `∑`. Both limits are required, and the lower
 * one must give a variable its first value. The product stops at a `+`, `−`,
 * relation or comma, so `∏ n + 1` means (∏ n) + 1. Use brackets to include
 * more.
 */
export const productsGrammar = defineGrammarPiece("products", () => ({
  beadTypes: ["product"],
  parselets: [productParselet],
  writers: [productWriter],
}));

/**
 * Lets {@link writeStrand} turn a limit into something a person could type,
 * such as "lim x→0" followed by `sin x/x`. {@link defaultGrammar} includes it.
 *
 * It only works in that direction. The parser can't understand limits yet, so a
 * limit that someone types is reported as an `unsupported` issue, with or
 * without this piece.
 */
export const limitsGrammar = defineGrammarPiece("limits", () => ({
  writers: [limitWriter],
}));

/**
 * Lets {@link writeStrand} turn a derivative into something a person could
 * type. {@link defaultGrammar} includes it.
 *
 * It only works in that direction, because the parser can't understand
 * derivatives yet. A typed `dy/dx` is treated as an ordinary fraction, `d`
 * times `y` over `d` times `x`, and a prime, as in `y′`, is reported as an
 * issue.
 *
 * A derivative can be written in several ways, and its `style` decides which:
 *
 * - `d/dx x³` or `d²/dx² y`, in front of what's differentiated. This is the
 *   default.
 * - `dy/dx`, as one fraction.
 * - `y′`, with primes. The derivative of a function is written this way too,
 *   as `f′`, so calling it gives `f′(x)`.
 *
 * The last two only work for the derivative of a single variable or function.
 * Anything else is written the first way, whatever its `style` says.
 */
export const derivativesGrammar = defineGrammarPiece("derivatives", () => ({
  writers: [derivativeWriter, functionDerivativeWriter],
}));

/**
 * Gives you Bamboo's standard rules for understanding math: numbers, variables,
 * operators, brackets, fractions, powers, integrals and more. Math inputs use
 * these rules unless you give them others, so you only need to call this when
 * you parse math yourself or want to change the rules.
 *
 * To parse with it, pass it to {@link resolveGrammar}, then give the resulting
 * `parselets` to {@link parseStructs}. To use it in a math input, include it in
 * the list you pass as the input's `grammar`.
 *
 * The grammar is made of pieces, one for each kind of notation, and each has an
 * option: `numbers`, `names`, `operators`, `brackets`, `fractions`, `scripts`,
 * `radicals`, `matrices`, `systems`, `piecewise`, `integrals`, `sums`,
 * `products`, `limits` and `derivatives`.
 *
 * - `false` leaves the piece out, so that notation isn't understood.
 * - An object changes the piece's settings. Three pieces have settings:
 *   `numbers` ({@link NumbersGrammarOptions}), `names`
 *   ({@link NameParseletOptions}) and `brackets`
 *   ({@link BracketParseletOptions}).
 *
 * Limits and derivatives can't be parsed yet. Their pieces only help
 * {@link writeStrand}, which works in the other direction and turns math into
 * what a person would type.
 *
 * @example
 * ```ts
 * import {
 *   chars,
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 *
 * const grammar = resolveGrammar([
 *   defaultGrammar({
 *     // Don't accept matrices.
 *     matrices: false,
 *     // Treat "cost" as one variable. Otherwise it means cos(t).
 *     names: { symbols: ["cost"] },
 *   }),
 * ]);
 *
 * parseStructs(chars("2cost+1"), grammar.parselets, {}).result;
 * // → 2 times "cost", plus 1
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
