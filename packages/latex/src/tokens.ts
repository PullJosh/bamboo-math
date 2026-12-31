/**
 * A `LatexToken` is one item of LaTeX: either a command, such as `\frac` or
 * `\{`, or a single character, such as `x`. LaTeX is split into these before
 * it's parsed, so `\frac12` is three tokens. You see them only when you write a
 * parsing rule for a command of your own (see {@link defineLatexPiece}).
 *
 * Spaces, comments, and commands that only change how the math looks, such as
 * `\,` and `\left`, are left out. Your rules don't need to handle them.
 *
 * `start` and `end` say where the token is in the text, so
 * `text.slice(token.start, token.end)` is what was written.
 */
export type LatexToken =
  | {
      /** Marks a command token. */
      readonly kind: "command";
      /**
       * The command's name without the backslash:
       * `frac` for `\frac`, and `{` for `\{`.
       */
      readonly name: string;
      /** The index of the backslash in the text. */
      readonly start: number;
      /** The index just after the command. */
      readonly end: number;
    }
  | {
      /** Marks a single-character token. */
      readonly kind: "char";
      /**
       * The character, such as `x`, `+` or `{`. A character that JavaScript
       * stores as two code units, such as `𝑥`, is still one token.
       */
      readonly value: string;
      /** The index of the character in the text. */
      readonly start: number;
      /** The index just after the character. */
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
 * Splits LaTeX math into the tokens the LaTeX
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
