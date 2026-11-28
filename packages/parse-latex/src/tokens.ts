import type { SourceRange } from "@math-libraries/parse";

/**
 * AI-GENERATED DESCRIPTION: One token of LaTeX math, as made by
 * {@link tokenizeLatex}: either a command such as `\frac` or `\{`, or a
 * single character. Each token records where it is in the text, as UTF-16
 * offsets.
 */
export type LatexToken =
  | {
      /** AI-GENERATED DESCRIPTION: Marks a command token. */
      readonly kind: "command";
      /**
       * AI-GENERATED DESCRIPTION: The command's name without the backslash:
       * `frac` for `\frac`, and `{` for `\{`.
       */
      readonly name: string;
      /** AI-GENERATED DESCRIPTION: The offset of the backslash. */
      readonly start: number;
      /** AI-GENERATED DESCRIPTION: The offset just after the command. */
      readonly end: number;
    }
  | {
      /** AI-GENERATED DESCRIPTION: Marks a single-character token. */
      readonly kind: "char";
      /**
       * AI-GENERATED DESCRIPTION: The character, such as `x`, `+` or `{`. A
       * character outside the Basic Multilingual Plane is one token.
       */
      readonly value: string;
      /** AI-GENERATED DESCRIPTION: The offset of the character. */
      readonly start: number;
      /** AI-GENERATED DESCRIPTION: The offset just after the character. */
      readonly end: number;
    };

/**
 * Commands that don't change what the math means: spacing, and how big what
 * follows is drawn.
 */
const ignoredCommands = new Set([
  ",",
  ":",
  ";",
  ">",
  "!",
  " ",
  "quad",
  "qquad",
  "thinspace",
  "medspace",
  "thickspace",
  "negthinspace",
  "enspace",
  "displaystyle",
  "textstyle",
  "limits",
  "nolimits",
]);

/** Commands that only size the delimiter after them, such as `\left`. */
const sizingCommands = new Set([
  "left",
  "right",
  "middle",
  "big",
  "Big",
  "bigg",
  "Bigg",
  "bigl",
  "Bigl",
  "biggl",
  "Biggl",
  "bigr",
  "Bigr",
  "biggr",
  "Biggr",
]);

/**
 * AI-GENERATED DESCRIPTION: Splits LaTeX math into the tokens the LaTeX
 * parselets read.
 *
 * A backslash followed by letters is one command token, and so is a
 * backslash followed by any one other character, such as `\{` or `\\`. A
 * command's name ends at the first character that isn't a letter, so
 * `\sin x` and `\sin{x}` both start with the command `sin`. Every other
 * character is a token of its own, so `12` is two tokens.
 *
 * Anything that changes only how the math looks is dropped: whitespace, `%`
 * comments, spacing commands such as `\,` and `\quad`, style commands such
 * as `\displaystyle` and `\limits`, and sizing commands such as `\left` and
 * `\big`, along with the `.` of an empty `\left.` or `\right.` delimiter.
 * The function never throws.
 *
 * @example
 * ```ts
 * import { tokenizeLatex } from "@math-libraries/parse-latex";
 *
 * tokenizeLatex("\\left( x \\right)").map((token) => token.kind);
 * // → ["char", "char", "char"]
 * ```
 */
export function tokenizeLatex(text: string): LatexToken[] {
  const tokens: LatexToken[] = [];
  let i = 0;
  /** Whether the last command dropped sized a delimiter, which may be `.`. */
  let sizing = false;
  while (i < text.length) {
    const start = i;
    const char = text[i]!;
    if (/\s/.test(char)) {
      i++;
      continue;
    }
    if (char === "%") {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    if (char === "\\") {
      i++;
      let name = "";
      while (i < text.length && /[a-zA-Z]/.test(text[i]!)) name += text[i++];
      if (name === "" && i < text.length) {
        const code = text.codePointAt(i)!;
        name = String.fromCodePoint(code);
        i += name.length;
      }
      if (ignoredCommands.has(name)) continue;
      if (sizingCommands.has(name)) {
        sizing = true;
        continue;
      }
      tokens.push({ kind: "command", name, start, end: i });
      sizing = false;
      continue;
    }
    const value = String.fromCodePoint(text.codePointAt(i)!);
    i += value.length;
    if (sizing && value === ".") {
      sizing = false;
      continue;
    }
    sizing = false;
    tokens.push({ kind: "char", value, start, end: i });
  }
  return tokens;
}

/**
 * AI-GENERATED DESCRIPTION: The offsets in the LaTeX text covered by a
 * source range from parsing `tokens`, such as an issue's range, so it can be
 * highlighted in the text.
 *
 * An empty range sits at the start of the token after it, or at the end of
 * the last token if there's none after it. The range's `path` is ignored: the
 * LaTeX parselets never parse nested sources, so it's always empty.
 */
export function textRangeOf(
  tokens: readonly LatexToken[],
  range: SourceRange,
): { start: number; end: number } {
  if (range.start === range.end) {
    const at = tokens[range.start]?.start ?? tokens.at(-1)?.end ?? 0;
    return { start: at, end: at };
  }
  return { start: tokens[range.start]!.start, end: tokens[range.end - 1]!.end };
}
