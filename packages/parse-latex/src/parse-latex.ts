import {
  parse,
  type ParseResult,
  type SourceMapEntry,
} from "@math-libraries/parse";
import type { Strand } from "@math-libraries/strands";
import { latexParselets } from "./latex-parselets.js";
import { textRangeOf, tokenizeLatex, type LatexToken } from "./tokens.js";

/**
 * AI-GENERATED DESCRIPTION: Reads LaTeX math into a strand of beads: the
 * beads a math input would hold had someone typed the same math. The strand
 * can go into an input as its value, or to `parseStructs` from
 * `@math-libraries/strands` to get structs.
 *
 * Every range in the result (each issue's, each fragment's and each source
 * map entry's) counts characters of `text`, with an empty `path`, so
 * `text.slice(range.start, range.end)` is the text it covers. Whitespace,
 * comments, spacing commands such as `\,` and sizing commands such as
 * `\left` don't change the beads, and no range starts or ends on them.
 *
 * @param text - The LaTeX math, bare, with no `$` around it.
 * @param options - How to read it.
 * @param options.symbols - Extra tokens to read as characters, keyed by the
 * token as written in LaTeX, such as `"\\degree"` or `"*"`, with the
 * characters to write for it, such as `"°"` or `"⋅"`. An entry replaces the
 * default for the same token. To read a command as a function name, map it
 * to the name's letters, as in `{ "\\sgn": "sgn" }`.
 *
 * @example
 * ```ts
 * import { parseLatex } from "@math-libraries/parse-latex";
 * import {
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@math-libraries/strands";
 *
 * const { result: strand, issues } = parseLatex("90\\degree + \\frac{1}{2}x", {
 *   symbols: { "\\degree": "°" },
 * });
 * if (strand) {
 *   const { parselets } = resolveGrammar([defaultGrammar()]);
 *   const { result } = parseStructs(strand, parselets, {});
 * }
 * ```
 */
export function parseLatex(
  text: string,
  options: { symbols?: Readonly<Record<string, string>> } = {},
): ParseResult<Strand> {
  const tokens = tokenizeLatex(text);
  const { result, issues, fragments, sourceMap } = parse(
    tokens,
    latexParselets(options.symbols),
    undefined,
  );
  return {
    result,
    issues: issues.map((issue) => ({
      ...issue,
      range: textRangeOf(tokens, issue.range),
    })),
    fragments: fragments.map((fragment) => ({
      ...fragment,
      range: textRangeOf(tokens, fragment.range),
    })),
    sourceMap: sourceMap.map((entry) => entryInText(tokens, entry)),
  };
}

/**
 * AI-GENERATED DESCRIPTION: A source map entry, and the entries inside it,
 * with ranges in characters of the text `tokens` came from.
 */
function entryInText(
  tokens: readonly LatexToken[],
  entry: SourceMapEntry<Strand>,
): SourceMapEntry<Strand> {
  return {
    ...entry,
    range: textRangeOf(tokens, entry.range),
    ...(entry.inner && { inner: textRangeOf(tokens, entry.inner) }),
    parts: entry.parts.map((part) => entryInText(tokens, part)),
  };
}
