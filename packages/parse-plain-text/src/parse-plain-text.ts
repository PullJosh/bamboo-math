import {
  parse,
  type ParseResult,
  type SourceMapEntry,
} from "@bamboo-math/parse";
import type { Strand } from "@bamboo-math/strands";
import { plainTextParselets } from "./parselets.js";
import {
  textRangeOf,
  tokenizePlainText,
  type PlainTextToken,
} from "./tokens.js";

/**
 * Reads math written as plain text into a strand of beads, such as `(x+1)/2`,
 * `x^2` or `sqrt(x)`: the beads a math input would hold had someone typed the
 * same math. It reads what an input copies as plain text, and what people
 * type into calculators and spreadsheets.
 *
 * A slash takes everything before it back to an operator, and one number,
 * name or group after it, so `2x/3` is all one fraction, and `1/2x` is ½
 * times x. Parentheses that only group a fraction's parts or a script are
 * dropped. Greek letters are read by name, as `pi`, and only where the name
 * stands alone, so `pix` is three letters. Raised and lowered characters are
 * scripts, so `x²` is `x^2`, and `√` is `sqrt`. Other characters
 * with one reading get it: `½` is a fraction, and `∛x` a cube root.
 *
 * Every range in the result (each issue's, each fragment's and each source
 * map entry's) counts characters of `text`, with an empty `path`, so
 * `text.slice(range.start, range.end)` is the text it covers. Whitespace is
 * dropped, and no range starts or ends on it.
 *
 * @param text - The math.
 *
 * @example
 * ```ts
 * import { parsePlainText } from "@bamboo-math/parse-plain-text";
 * import {
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 *
 * const { result: strand } = parsePlainText("(x+1)/2 >= sqrt(x)");
 * if (strand) {
 *   const { parselets } = resolveGrammar([defaultGrammar()]);
 *   const { result } = parseStructs(strand, parselets, {});
 * }
 * ```
 */
export function parsePlainText(
  text: string,
): Omit<ParseResult<Strand>, "pairs"> {
  const tokens = tokenizePlainText(text);
  const { result, issues, fragments, sourceMap } = parse(
    tokens,
    plainTextParselets,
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
  tokens: readonly PlainTextToken[],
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
