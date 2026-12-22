import {
  parse,
  type ParseResult,
  type SourceMapEntry,
} from "@bamboo-math/parse";
import type { Strand } from "@bamboo-math/strands";
import { latexParselets } from "./latex-parselets.js";
import { textRangeOf, tokenizeLatex, type LatexToken } from "./tokens.js";

/**
 * Reads LaTeX math into a strand of beads: the
 * beads a math input would hold had someone typed the same math. The strand
 * can go into an input as its value, or to `parseStructs` from
 * `@bamboo-math/strands` to get structs.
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
 * import { parseLatex } from "@bamboo-math/parse-latex";
 * import {
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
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
): Omit<ParseResult<Strand>, "pairs"> {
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
    sourceMap: entriesInText(tokens, sourceMap),
  };
}

/**
 * Source map entries, and the entries inside them, with ranges in characters
 * of the text `tokens` came from. A long sum's entries nest as deep as it is
 * long, so this keeps its own list of them instead of recursing.
 */
function entriesInText(
  tokens: readonly LatexToken[],
  entries: readonly SourceMapEntry<Strand>[],
): SourceMapEntry<Strand>[] {
  // Every entry, each one before the entries inside it.
  const all = [...entries];
  for (const entry of all) all.push(...entry.parts);
  const converted = new Map<SourceMapEntry<Strand>, SourceMapEntry<Strand>>();
  for (const entry of all.reverse()) {
    converted.set(entry, {
      ...entry,
      range: textRangeOf(tokens, entry.range),
      ...(entry.inner && { inner: textRangeOf(tokens, entry.inner) }),
      parts: entry.parts.map((part) => converted.get(part)!),
    });
  }
  return entries.map((entry) => converted.get(entry)!);
}
