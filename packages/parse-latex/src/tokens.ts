import type { SourceRange } from "@math-libraries/parse";

/**
 * One item of LaTeX source: a command such as `\frac` or `\{`, or any other
 * character, with where it is in the text. Whitespace, comments, spacing
 * commands and delimiter sizing are dropped, since they don't change what the
 * math means.
 */
export type LatexToken =
  | {
      readonly kind: "command";
      /** The name after the backslash: `frac` for `\frac`, `{` for `\{`. */
      readonly name: string;
      /** The offset in the text the token starts at, its backslash. */
      readonly start: number;
      /** The offset in the text just after the token. */
      readonly end: number;
    }
  | {
      readonly kind: "char";
      /** The character, such as `x`, `+` or `{`. */
      readonly value: string;
      readonly start: number;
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
 * Splits LaTeX math into the tokens its parselets read. A backslash and the
 * letters after it are one command, as is a backslash and the one other
 * character after it, such as `\{` or `\\`. Every other character is its own
 * token, so `12` is two tokens and digits are joined by the parselets.
 *
 * Whitespace, `%` comments, spacing commands such as `\,` and `\quad`, style
 * commands such as `\displaystyle` and `\limits`, and sizing commands such as
 * `\left` and `\big` are dropped, along with the `.`
 * of an empty `\left.` or `\right.` delimiter. A command's letters end at the
 * first character that isn't one, so `\sin x` and `\sin{x}` both start with
 * the command `sin`.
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
 * The offsets in the text that a source range from parsing `tokens` covers.
 * An empty range is at the offset of the token after it.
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
