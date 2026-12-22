import type { SourceRange } from "@bamboo-math/parse";
import { knownFunctions } from "@bamboo-math/structs";

/** One token of plain text math, as made by {@link tokenizePlainText}. */
export interface PlainTextToken {
  /**
   * - `number`: digits, with at most one decimal point.
   * - `word`: a name the parselets know, such as `pi`, `sqrt` or `sin`.
   * - `symbol`: anything else: a letter, an operator or a bracket.
   */
  readonly kind: "number" | "word" | "symbol";
  /** The token as written. */
  readonly value: string;
  /** The offset of its first character. */
  readonly start: number;
  /** The offset just after it. */
  readonly end: number;
  /** Whether whitespace comes before it. */
  readonly spaced: boolean;
  /**
   * For a bracket or bar that has a partner, the partner's index among the
   * tokens. One without a partner is a character like any other.
   */
  partner?: number;
}

/** Words that write one character, in AsciiMath's spellings. */
export const wordChars: Readonly<Record<string, string>> = {
  oo: "∞",
  inf: "∞",
  infinity: "∞",
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  tau: "τ",
  upsilon: "υ",
  phi: "φ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
  Gamma: "Γ",
  Delta: "Δ",
  Theta: "Θ",
  Lambda: "Λ",
  Xi: "Ξ",
  Pi: "Π",
  Sigma: "Σ",
  Upsilon: "Υ",
  Phi: "Φ",
  Psi: "Ψ",
  Omega: "Ω",
};

/** Words that are read only when they stand alone, not inside a longer one. */
const wholeWords = new Set([
  ...Object.keys(wordChars),
  "sum",
  "int",
  "lim",
  "if",
]);

/** Names found anywhere in a run of letters, longest first, as `2xsin(x)`. */
const names = ["sqrt", "root", ...knownFunctions].sort(
  (a, b) => b.length - a.length,
);

/** Symbols of more than one character. */
const longSymbols = ["...", "+-", "-+", "!=", "<=", ">=", "~~", "->"];

/** How deep brackets may nest and still be paired, so no text overflows the stack. */
const maxDepth = 100;

/** Whether `close` can end what `open` starts. `[0, 1)` is an interval. */
const pairs = (open: string, close: string) =>
  open === "{"
    ? close === "}" || close === ":}"
    : open !== "|" && (close === ")" || close === "]");

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * Splits plain text math into the tokens the plain text parselets read, and
 * pairs up its brackets and absolute value bars. Whitespace is dropped, but
 * each token remembers whether it had some before it. Never throws.
 */
export function tokenizePlainText(text: string): PlainTextToken[] {
  const tokens: PlainTextToken[] = [];
  /** The indexes of the brackets and bars still open. */
  const open: number[] = [];
  let spaced = false;
  let i = 0;

  const add = (kind: PlainTextToken["kind"], value: string) => {
    tokens.push({ kind, value, start: i, end: i + value.length, spaced });
    i += value.length;
    spaced = false;
  };
  /** Whether what's just before could be an operand, which a `|` would close. */
  const afterOperand = () => {
    const last = tokens.at(-1);
    if (last === undefined) return false;
    if (last.kind !== "symbol") return true;
    return last.partner !== undefined || /^[\p{L}!'′)\]}]$/u.test(last.value);
  };
  const pair = (at: number) => {
    const index = tokens.length - 1;
    tokens[index]!.partner = open[at]!;
    tokens[open[at]!]!.partner = index;
    open.length = at;
  };

  while (i < text.length) {
    const rest = text.slice(i, i + 64);
    const space = /^\s+/.exec(rest);
    if (space) {
      spaced = true;
      i += space[0].length;
      continue;
    }
    const number = /^(\d+(\.\d+)?|\.\d+)/.exec(rest);
    if (number) {
      add("number", number[0]);
      continue;
    }
    if (/^[A-Za-z]/.test(rest)) {
      const start = i;
      while (i < text.length && /[A-Za-z]/.test(text[i]!)) i++;
      const run = text.slice(start, i);
      i = start;
      if (wholeWords.has(run)) {
        add("word", run);
        continue;
      }
      for (let at = 0; at < run.length;) {
        const name = names.find((n) => run.startsWith(n, at));
        add(name ? "word" : "symbol", name ?? run[at]!);
        at += name?.length ?? 1;
      }
      continue;
    }
    const top = open.at(-1);
    if (
      rest.startsWith(":}") &&
      open.some((index) => tokens[index]!.value === "{")
    ) {
      add("symbol", ":}");
    } else {
      const long = longSymbols.find((symbol) => rest.startsWith(symbol));
      const [first] = graphemes.segment(rest);
      add("symbol", long ?? first!.segment);
    }
    const { value } = tokens.at(-1)!;
    if (value === "|") {
      const last = tokens.pop()!;
      const closes =
        top !== undefined && tokens[top]!.value === "|" && afterOperand();
      tokens.push(last);
      if (closes) pair(open.length - 1);
      else if (open.length < maxDepth) open.push(tokens.length - 1);
    } else if (["(", "[", "{"].includes(value)) {
      if (open.length < maxDepth) open.push(tokens.length - 1);
    } else if ([")", "]", "}", ":}"].includes(value)) {
      // A bar left open inside the brackets isn't an absolute value's.
      let at = open.length - 1;
      while (at >= 0 && tokens[open[at]!]!.value === "|") at--;
      if (at >= 0 && pairs(tokens[open[at]!]!.value, value)) pair(at);
    }
  }
  return tokens;
}

/** The range of the text that a range of `tokens` covers. */
export function textRangeOf(
  tokens: readonly PlainTextToken[],
  range: SourceRange,
): SourceRange {
  if (range.start === range.end) {
    const at = tokens[range.start]?.start ?? tokens.at(-1)?.end ?? 0;
    return { path: [], start: at, end: at };
  }
  return {
    path: [],
    start: tokens[range.start]!.start,
    end: tokens[range.end - 1]!.end,
  };
}
