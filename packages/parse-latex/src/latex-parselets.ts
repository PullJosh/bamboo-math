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

// The beads are what the input would hold had someone typed the math, so
// every question of what they mean, such as how far `\sin` reaches, is
// answered once, by the strands parselets.
/**
 * AI-GENERATED DESCRIPTION: The parselets that read LaTeX math into a strand of beads, in the order
 * they're tried, reading the default symbols and `symbols` as characters. An
 * entry of `symbols` replaces the default for the same token.
 */
export function latexParselets(
  symbols: Readonly<Record<string, string>> = {},
): LatexParselet[] {
  return [
    groupParselet,
    fractionParselet,
    radicalParselet,
    scriptParselet,
    bigOperatorParselet,
    environmentParselet,
    uprightParselet,
    defineSymbolParselet({ ...defaultSymbols, ...symbols }),
    unsupportedCommandParselet,
    unmatchedBraceParselet,
    sequenceParselet,
  ];
}
