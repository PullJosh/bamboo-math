import type { LatexParselet } from "./parselets.js";
import {
  bigOperatorParselet,
  environmentParselet,
  fractionParselet,
  groupParselet,
  radicalParselet,
  scriptParselet,
  sequenceParselet,
  unmatchedBraceParselet,
  unsupportedCommandParselet,
  uprightParselet,
} from "./structure-parselets.js";
import { defaultSymbols, defineSymbolParselet } from "./symbol-parselets.js";

/** AI-GENERATED DESCRIPTION: Options for {@link defineLatexParselets}. */
export interface LatexParseletOptions {
  /**
   * AI-GENERATED DESCRIPTION: Extra tokens to read as characters, keyed by
   * the token as written in LaTeX, such as `"\\degree"` or `"*"`, with the
   * characters to write for it, such as `"°"` or `"⋅"`.
   *
   * An entry replaces the default for the same token. To read a command as a
   * function name, map it to the name's letters, as in
   * `{ "\\sgn": "sgn" }`.
   */
  symbols?: Readonly<Record<string, string>>;
}

// The beads are what the input would hold had someone typed the math, so
// every question of what they mean, such as how far `\sin` reaches, is
// answered once, by the strands parselets.
/**
 * AI-GENERATED DESCRIPTION: Makes the parselets that read LaTeX math into a
 * strand of beads, in the order they're tried.
 *
 * Pass them to {@link parse} along with the tokens from
 * {@link tokenizeLatex}. They don't read the parse's context, so any value
 * will do. The strand holds the same beads a math input would hold if
 * someone had typed the math, so it can go into an input as its value, or to
 * `parseStructs` from `@math-libraries/strands` to get structs.
 *
 * Each call returns a new array, which you can add your own parselets to or
 * remove some from.
 *
 * @example
 * ```ts
 * import { parse } from "@math-libraries/parse";
 * import {
 *   defineLatexParselets,
 *   tokenizeLatex,
 * } from "@math-libraries/parse-latex";
 * import {
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@math-libraries/strands";
 *
 * const tokens = tokenizeLatex("\\frac{1}{2}x^2");
 * const { result: strand } = parse(tokens, defineLatexParselets(), undefined);
 * const { parselets } = resolveGrammar([defaultGrammar()]);
 * const { result } = parseStructs(strand!, parselets, {});
 * ```
 */
export function defineLatexParselets(
  options: LatexParseletOptions = {},
): LatexParselet[] {
  return [
    groupParselet,
    fractionParselet,
    radicalParselet,
    scriptParselet,
    bigOperatorParselet,
    environmentParselet,
    uprightParselet,
    defineSymbolParselet({ ...defaultSymbols, ...options.symbols }),
    unsupportedCommandParselet,
    unmatchedBraceParselet,
    sequenceParselet,
  ];
}

/**
 * AI-GENERATED DESCRIPTION: The parselets {@link defineLatexParselets} makes
 * with no options. Shared, so copy the array before changing it.
 */
export const defaultLatexParselets: readonly LatexParselet[] =
  defineLatexParselets();
