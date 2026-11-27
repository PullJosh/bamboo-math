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

/** How LaTeX is written as beads. */
export interface LatexParseletOptions {
  /**
   * What tokens write as char beads, beside the default symbols, each one
   * replacing a default for the same token: each token as written, such as `"\\degree"` or `"*"`, with the
   * characters it writes, such as `"°"` or `"⋅"`. A function command written
   * as its name, such as `{ "\\sgn": "sgn" }`, writes its letters.
   */
  symbols?: Readonly<Record<string, string>>;
}

/**
 * Makes the parselets that read LaTeX math into beads, configured by
 * `options`, in the order they're tried. Pass them to `parse` from
 * `@math-libraries/parse` with the tokens from `tokenizeLatex`; they read no
 * context. The result is a strand, which `parseStructs` from
 * `@math-libraries/strands` reads into structs:
 *
 * ```ts
 * const tokens = tokenizeLatex("\\frac{1}{2}x^2");
 * const { result: strand } = parse(tokens, defineLatexParselets(), undefined);
 * const { parselets } = resolveGrammar([defaultGrammar()]);
 * const { result } = parseStructs(strand!, parselets, {});
 * ```
 *
 * The beads are what the input would hold had someone typed the math, so
 * every question of what they mean, such as how far `\sin` reaches, is
 * answered once, by the beads parselets. The array is a fresh one each time,
 * so a caller can add parselets of its own to it, or take some out.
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

/** The parselets with the default options. */
export const defaultLatexParselets: readonly LatexParselet[] =
  defineLatexParselets();
