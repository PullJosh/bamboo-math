import { bead, fraction, strandAt, type Strand } from "@math-libraries/strands";
import { defineKeyHandler } from "../../key-handler.js";
import { editingSection } from "../../shortcuts.js";
import { rangeOf, type StrandRange } from "../../range.js";

/**
 * AI-GENERATED DESCRIPTION: A function that decides how much of what's before
 * the caret `/` takes into a new fraction's numerator.
 *
 * It's given the strand the caret is in and the caret's gap, and returns the
 * gap where the numerator starts. The numerator is the beads from there up to
 * the caret, so returning `gap` itself leaves the numerator empty.
 */
export type NumeratorRule = (strand: Strand, gap: number) => number;

/**
 * AI-GENERATED DESCRIPTION: The characters at which {@link defaultNumerator}
 * stops looking back, such as `+`, `=` and `,`. Typing `/` after `a+3y` takes
 * only `3y` into the numerator.
 */
export const numeratorOperators: readonly string[] = [
  "+",
  "−",
  "-",
  "±",
  "∓",
  "=",
  "<",
  ">",
  "≤",
  "≥",
  "≠",
  "≈",
  ",",
  ";",
  ":",
  "⋅",
  "×",
  "÷",
  "→",
];

/** The value of a char bead, or `undefined` for any other bead. */
function charValue(strand: Strand, index: number): unknown {
  const b = strand[index];
  return b?.type === "char" ? b.properties.value : undefined;
}

/**
 * AI-GENERATED DESCRIPTION: The {@link NumeratorRule} that `/` uses by
 * default: it takes the run of beads before the caret, back to the start of
 * the strand, an opening `(`, or one of the {@link numeratorOperators}.
 *
 * A parenthesized group ending at the caret is taken whole, so `/` after
 * `2(a+b)` takes all of it. Beads other than characters, such as a radical,
 * are always part of the run.
 */
export const defaultNumerator: NumeratorRule = (strand, gap) => {
  let start = gap;
  while (start > 0) {
    const value = charValue(strand, start - 1);
    if (value === "(" || numeratorOperators.includes(value as string)) break;
    start = value === ")" ? groupStart(strand, start - 1) : start - 1;
  }
  return start;
};

/**
 * Where the parenthesized group ending with the `)` at `close` starts: the
 * index of its matching `(`, or `close` itself when there's none.
 */
function groupStart(strand: Strand, close: number): number {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    const value = charValue(strand, i);
    if (value === ")") depth++;
    if (value === "(" && --depth === 0) return i;
  }
  return close;
}

/**
 * AI-GENERATED DESCRIPTION: Makes a key handler for `/` that makes a fraction,
 * with your own rule for what goes in the numerator.
 *
 * With a strand range selected, the range becomes the numerator; a slot range
 * is cleared first. With only a caret, `numerator` decides what's taken. The
 * caret then goes to the denominator, or to the numerator if it's empty. The
 * help screen lists it as "Fraction". {@link slashFraction} is the one made
 * with `numerator` left as its default, {@link defaultNumerator}.
 */
export function defineSlashFraction({
  numerator = defaultNumerator,
}: { numerator?: NumeratorRule } = {}) {
  return defineKeyHandler({
    help: { name: "Fraction", section: editingSection },
    keys: "/",
    handle(_press, tx) {
      const { config } = tx;
      let range = rangeOf(tx.state.root, tx.state.selection, config);
      // A slot range is cleared, as typing would, and the fraction made in
      // its first slot.
      if (range.kind === "slots") {
        tx.delete(range);
        range = rangeOf(
          tx.state.root,
          tx.state.selection,
          config,
        ) as StrandRange;
      }
      const start =
        range.start === range.end
          ? numerator(strandAt(tx.state.root, range.path), range.start)
          : range.start;
      const empty = start === range.end;
      tx.wrap(
        { ...range, start },
        bead(fraction),
        "numerator",
        empty ? "numerator" : "denominator",
      );
    },
  });
}

/**
 * AI-GENERATED DESCRIPTION: The key handler for `/` that the
 * {@link fractions} plugin uses by default, made by
 * {@link defineSlashFraction} with {@link defaultNumerator}.
 */
export const slashFraction = defineSlashFraction();
