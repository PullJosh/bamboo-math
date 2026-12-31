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

/**
 * Changes how the `/` key makes fractions. These are the options of the
 * {@link fractions} plugin. Pass them to it directly, or through the defaults,
 * as in `defaults({ fractions: { … } })`.
 */
export interface FractionsOptions {
  /**
   * Whether pressing `/` makes a fraction. With `false`, `/` types a slash.
   * Fractions can still get into the input in other ways, such as by pasting.
   *
   * @defaultValue `true`
   */
  slashKey?: boolean;
  /**
   * Chooses how much of what's before the caret goes into the numerator when
   * the user presses `/`. Most inputs can leave this out.
   *
   * By default, `/` takes everything back to the nearest operator. After
   * `2 + 3x`, it takes the `3x`. It takes a pair of brackets whole, so after
   * `(1 + 2)` it takes all of that. It stops at a bracket that hasn't been
   * closed yet.
   *
   * An operator here is any symbol that the input's grammar (its rules for
   * understanding typed math) reads between two things, such as `+` or an
   * operator of your own. One that binds tighter than multiplication written
   * without a sign, as in `2x`, doesn't count. A structure defined with the
   * role `"operator"`, such as ∑, also stops it.
   *
   * The rule isn't used when some math is selected. The selection becomes the
   * numerator.
   *
   * @example
   * ```ts
   * import { defaults } from "@bamboo-math/input";
   *
   * // Take only the one character or structure before the caret.
   * const plugins = [
   *   defaults({
   *     fractions: { numeratorRule: (_strand, gap) => Math.max(gap - 1, 0) },
   *   }),
   * ];
   * ```
   */
  numeratorRule?: NumeratorRule;
}

/**
 * Lets people type fractions in a math input. Pressing `/` turns what's just
 * before the caret into a numerator and moves the caret to the denominator, so
 * typing `1/2` makes a fraction with 1 on top and 2 below. If some math is
 * selected, that becomes the numerator.
 *
 * This plugin is included in `defaults()`. If you're building your own list of
 * plugins instead, also import its stylesheet,
 * `@bamboo-math/input/dom/fractions.css`.
 *
 * Screen readers hear a simple fraction as ordinary words, such as "three
 * fifths". Any other fraction has its start and end announced, as in
 * "StartFraction 1 Over x EndFraction", which is how MathSpeak, a standard for
 * speaking math, says it. A fraction is simple when its numerator is a number
 * from 1 to 9 and its denominator a number from 2 to 99.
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
