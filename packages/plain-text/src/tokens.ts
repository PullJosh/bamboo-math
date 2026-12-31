import type { FormatTokenizeContext, FormatToken } from "@bamboo-math/strands";

/**
 * A `PlainTextToken` is one item of plain text math: a number, a word, a
 * symbol, or a run of raised or lowered characters. The text `2 pi` has two,
 * `2` and `pi`. You get them from the {@link PlainTextReader} when you write a
 * parsing rule of your own.
 */
export interface PlainTextToken extends FormatToken {
  /**
   * What kind of item it is:
   *
   * - `number`: digits, with at most one decimal point.
   * - `word`: a word that one of the format's pieces lists in its `words`, such
   *   as `pi` or `sin`. Any other word is one `symbol` for each letter.
   * - `script`: a run of small raised or lowered characters, such as `⁻¹` or
   *   `₁₀`.
   * - `symbol`: anything else, such as a letter, an operator or a bracket.
   */
  readonly kind: "number" | "word" | "script" | "symbol";
  /** The item exactly as it was typed, such as `"<="`. */
  readonly value: string;
  /** Where it starts in the text, as the index of its first character. */
  readonly start: number;
  /** Where it ends in the text, as the index just after its last character. */
  readonly end: number;
  /** Whether there was a space, or other whitespace, right before it. */
  readonly spaced: boolean;
  /**
   * For a bracket or an absolute value bar, the index of the one it pairs with,
   * counted in tokens rather than characters. It's left out for a bracket or
   * bar that has no match, which is then treated as an ordinary character.
   */
  partner?: number;
}

/** Pairs up the characters of two strings. */
const zip = (from: string, to: string): ReadonlyMap<string, string> =>
  new Map([...from].map((char, i) => [char, [...to][i]!]));

/** Raised characters, and what each is a small copy of. */
const raised = zip(
  "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻᴬᴮᴰᴱᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾᴿᵀᵁⱽᵂᵝᵞᵟᵠᵡᶿ",
  "0123456789+−=()abcdefghijklmnoprstuvwxyzABDEGHIJKLMNOPRTUVWβγδφχθ",
);

/** Lowered characters, and what each is a small copy of. */
const lowered = zip(
  "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓᵦᵧᵨᵩᵪ",
  "0123456789+−=()aehijklmnoprstuvxβγρφχ",
);

const scriptRuns = [raised, lowered].map(
  (chars) => new RegExp(`^[${[...chars.keys()].join("")}]+`, "u"),
);

/** What a `script` token says, and whether it's raised or lowered. */
export function scriptIn({ value }: PlainTextToken): {
  sign: "^" | "_";
  text: string;
} {
  const chars = raised.has(value[0]!) ? raised : lowered;
  return {
    sign: chars === raised ? "^" : "_",
    text: Array.from(value, (char) => chars.get(char)!).join(""),
  };
}

/** Symbols of more than one character. */
const longSymbols = ["...", "+-", "-+", "!=", "<=", ">=", "~~", "->"];

/** How deep brackets may nest and still be paired, so no text overflows the stack. */
const maxDepth = 100;

/** Whether `close` can end what `open` starts. `[0, 1)` is an interval. */
const pairs = (open: string, close: string) =>
  open === "{"
    ? close === "}" || close === ":}"
    : open !== "|" && (close === ")" || close === "]");

/** Characters that show nothing, as copied math has between a function and its argument. */
const invisible = /^[\u200B-\u200D\u2060-\u2064]+/;

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/**
 * Splits plain text math into the tokens the plain text parselets read, and
 * pairs up its brackets and absolute value bars. Whitespace is dropped, but
 * each token remembers whether it had some before it. Never throws.
 */
export function tokenizePlainText(
  text: string,
  { words }: Pick<FormatTokenizeContext, "words">,
): PlainTextToken[] {
  /** The words found anywhere in a run of letters, longest first. */
  const names = [...words.keys()]
    .filter((word) => words.get(word) === "anywhere")
    .sort((a, b) => b.length - a.length);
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
    return (
      last.partner !== undefined ||
      /^[\p{L}\p{No}!'’′″‴)\]}]$/u.test(last.value)
    );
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
    const unseen = invisible.exec(rest);
    if (unseen) {
      i += unseen[0].length;
      continue;
    }
    const number = /^(\d+(\.\d+)?|\.\d+)/.exec(rest);
    if (number) {
      add("number", number[0]);
      continue;
    }
    const script = scriptRuns.map((run) => run.exec(rest)?.[0]).find(Boolean);
    if (script) {
      add("script", script);
      continue;
    }
    if (/^[A-Za-z]/.test(rest)) {
      const start = i;
      while (i < text.length && /[A-Za-z]/.test(text[i]!)) i++;
      const run = text.slice(start, i);
      i = start;
      if (words.has(run)) {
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
