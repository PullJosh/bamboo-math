import { bead } from "../bead-type.js";
import { fraction } from "../bead-types.js";
import { defineKeyHandler } from "../key-handler.js";
import { editingSection } from "../shortcuts.js";
import { strandAt } from "../position.js";
import { rangeOf, type StrandRange } from "../range.js";
import type { Strand } from "../strand.js";

/**
 * Where a fraction's numerator starts, when `/` is pressed with a caret at
 * `gap` in `strand`: the numerator is the beads from the returned gap up to
 * `gap`.
 */
export type NumeratorRule = (strand: Strand, gap: number) => number;

/**
 * The operator chars that end the default numerator rule's run of beads:
 * `/` after `a+3y` takes only `3y`.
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
 * The default numerator rule: the contiguous run of beads before the caret,
 * back to the strand's start or an operator char from `numeratorOperators`.
 * Any bead other than a char is part of the run, and a balanced parenthesized
 * group is taken whole.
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
 * A key handler for `/` that makes a fraction. With a selection, the
 * selection becomes the numerator; otherwise `numerator` decides what does.
 * The caret lands in the denominator, or in the numerator when it's empty.
 * The built-in is `slashFraction`, made with the default numerator rule.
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

/** The built-in `/` key handler, with the default numerator rule. */
export const slashFraction = defineSlashFraction();
