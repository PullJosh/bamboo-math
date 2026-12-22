import { fraction, type Bead, type Strand } from "@bamboo-math/strands";
import { defineBead } from "../../define-bead.js";
import { barShape, mark, stack } from "../../drawing.js";
import { defineSlashFraction, slashFraction } from "./key-handlers.js";
import type { NumeratorRule } from "./numerator.js";
import { definePlugin } from "../../plugin.js";
import { nestingDepth, readSlot, type Verbosity } from "../../reading.js";
import { renderSlot } from "../../renderer.js";

// The `fractions` plugin (ADR 0029), made with the same public exports plugin
// authors use. Its bead is styled by `fractions.css`, beside it.

/** "Nest", "NestTwice", "Nest3" … by depth past the first. */
function nestPrefix(depth: number): string {
  if (depth <= 1) return "";
  if (depth === 2) return "Nest";
  if (depth === 3) return "NestTwice";
  return `Nest${depth - 1}`;
}

function fractionWords(
  depth: number,
  verbosity: Verbosity,
): [start: string, over: string, end: string] {
  if (verbosity === "superbrief") {
    const nest = nestPrefix(depth);
    return [`${nest}Frac`, `${nest}Over`, `${nest}EndFrac`];
  }
  const word = verbosity === "verbose" ? "Fraction" : "Frac";
  return [
    `${"Start".repeat(depth)}${word}`,
    "Over".repeat(depth),
    `${"End".repeat(depth)}${word}`,
  ];
}

/** The digits a strand holds, or `undefined` if it holds anything else. */
function digitsIn(strand: Strand): string | undefined {
  let digits = "";
  for (const bead of strand) {
    const value = bead.type === "char" ? bead.properties.value : undefined;
    if (typeof value !== "string" || !/^\d$/.test(value)) return undefined;
    digits += value;
  }
  return digits === "" ? undefined : digits;
}

const ones = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const tens = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];
const ordinalOnes: Readonly<Record<number, string>> = {
  1: "first",
  2: "second",
  3: "third",
  5: "fifth",
  8: "eighth",
  9: "ninth",
  12: "twelfth",
};

/** "third", "twelfth", "twentieth", "twenty fifth", for 3 to 99. */
function ordinalWord(n: number): string {
  if (n < 20) return ordinalOnes[n] ?? `${ones[n]}th`;
  const ten = tens[Math.floor(n / 10)]!;
  if (n % 10 === 0) return `${ten.slice(0, -1)}ieth`;
  return `${ten} ${ordinalWord(n % 10)}`;
}

/**
 * The words of a fraction MathSpeak reads with ordinals, "one half" or
 * "three twenty fifths": a numerator from 1 to 9 over a denominator from 2
 * to 99, each written in digits only. `undefined` for any other fraction.
 */
function numericFraction(bead: Bead): string | undefined {
  const numerator = digitsIn(bead.slots.numerator as Strand);
  const denominator = digitsIn(bead.slots.denominator as Strand);
  if (numerator === undefined || denominator === undefined) return undefined;
  if (!/^[1-9]$/.test(numerator) || !/^[1-9]\d?$/.test(denominator)) {
    return undefined;
  }
  const n = Number(numerator);
  const d = Number(denominator);
  if (d < 2) return undefined;
  const plural = n > 1;
  const part =
    d === 2
      ? plural
        ? "halves"
        : "half"
      : `${ordinalWord(d)}${plural ? "s" : ""}`;
  return `${ones[n]} ${part}`;
}

/**
 * Draws a numerator over a bar over a denominator. The baseline is the
 * bottom of the numerator, the top of the bar, raised so the bar's middle
 * is on the math axis.
 *
 * Reads a fraction as MathSpeak does: "StartFraction 1 Over x EndFraction",
 * brief "StartFrac … EndFrac", superbrief "Frac … EndFrac". A fraction with
 * fractions directly inside it repeats its markers once per level of the
 * deepest nesting: "StartStartFraction … OverOver … EndEndFraction", in
 * superbrief "NestFrac … NestOver … NestEndFrac". A small fraction of digits
 * is read with an ordinal, "one half", "three fifths", at every verbosity,
 * and doesn't count as nested.
 */
export const fractionBead = defineBead({
  ...fraction,
  render: () =>
    stack(
      [
        renderSlot("numerator", {
          size: "fraction",
          class: "bamboo-fraction-numerator",
        }),
        mark(barShape),
        renderSlot("denominator", {
          size: "fraction",
          class: "bamboo-fraction-denominator",
        }),
      ],
      {
        baseline: { index: 0, at: "below" },
        raise: "calc(0.5ex + var(--bamboo-mark-thickness) / 2)",
        class: "bamboo-fraction",
      },
    ),
  read: {
    name: "fraction",
    slots: {
      numerator: { name: "numerator", short: "num" },
      denominator: { name: "denominator", short: "den" },
    },
    speech: (bead, { verbosity }) => {
      const numeric = numericFraction(bead);
      if (numeric) return [numeric];
      const depth = nestingDepth(bead, "fraction", {
        counts: (inner) => numericFraction(inner) === undefined,
      });
      const [start, over, end] = fractionWords(depth, verbosity);
      return [start, readSlot("numerator"), over, readSlot("denominator"), end];
    },
  },
});

/** Options for the {@link fractions} plugin. */
export interface FractionsOptions {
  /**
   * Whether `/` makes a fraction. With `false`, `/`
   * is typed as a character, and fractions can still be pasted or made by
   * other key handlers.
   *
   * @defaultValue `true`
   */
  slashKey?: boolean;
  /**
   * What `/` takes into the numerator when only a
   * caret is selected.
   *
   * By default it takes the run of beads before the caret, back to the start
   * of the strand, an operator or a bracket that's still open, and takes a
   * pair of brackets whole. An operator is any the grammar reads between two
   * operands, such as `+` or one of your own, unless it binds tighter than
   * operands side by side, or any bead whose bead type gives it the role
   * `"operator"`, such as `∑`. To change the default only in some places,
   * return the rule's third argument, where the numerator starts by default,
   * everywhere else.
   */
  numeratorRule?: NumeratorRule;
}

/**
 * The plugin that brings the fraction bead type and
 * the `/` key that makes one.
 *
 * Fractions are read aloud as MathSpeak reads them, such as "StartFraction 1
 * Over x EndFraction". A small fraction of digits, a numerator from 1 to 9
 * over a denominator from 2 to 99, is read with an ordinal instead, such as
 * "three fifths". Its styles are in
 * `@bamboo-math/input/dom/fractions.css`.
 *
 * @example
 * ```ts
 * import { defaults } from "@bamboo-math/input";
 *
 * // Keep fractions, but let `/` type a slash.
 * const plugins = [defaults({ fractions: { slashKey: false } })];
 * ```
 */
export const fractions = definePlugin(
  "fractions",
  ({ slashKey = true, numeratorRule }: FractionsOptions = {}) => ({
    beads: [fractionBead],
    keyHandlers: !slashKey
      ? []
      : [
          numeratorRule
            ? defineSlashFraction({ numerator: numeratorRule })
            : slashFraction,
        ],
  }),
);
