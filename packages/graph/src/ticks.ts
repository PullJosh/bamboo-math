// Where an axis's grid lines and numbers go, and how the numbers are written.
import type { ExactStep } from "./numbers.js";

/** A grid step of 1, 2 or 5 times a power of ten, at least `min` pixels. */
export function gridStep(scale: number, min: number): number {
  const raw = min / scale;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
}

/** How a number is written: on one line, or as a fraction. */
export type Written =
  | { readonly text: string }
  | { readonly sign: string; readonly over: string; readonly under: string };

/** One axis's grid lines and numbers. */
export interface Ticks {
  /** The space between grid lines. */
  readonly step: number;
  /** Each grid line in the window: its value, and which multiple it is. */
  readonly lines: readonly { readonly at: number; readonly n: number }[];
  readonly exact?: ExactStep;
  /** Whether the step was asked for, and not chosen to suit the window. */
  readonly given: boolean;
}

/**
 * The step for an axis with none given: 1 where that's comfortable, as graph
 * paper has, and otherwise 1, 2 or 5 times a power of ten.
 */
export const comfortableStep = (scale: number) =>
  scale >= 14 && scale <= 60 ? 1 : gridStep(scale, 18);

/** The most grid lines an axis may have. */
const mostLines = 200;

export function ticksOf(
  [from, to]: readonly [number, number],
  step: number,
  { given = false, exact }: { given?: boolean; exact?: ExactStep | undefined },
): Ticks {
  // Room for a window's end that rounding puts just inside a line.
  const slack = 1e-9;
  const first = Math.ceil(from / step - slack);
  const last = Math.floor(to / step + slack);
  if (last - first >= mostLines) {
    throw new RangeError(
      `A step of ${step} is too small for a window from ${from} to ${to}.`,
    );
  }
  const lines = Array.from(
    { length: Math.max(last - first + 1, 0) },
    (_, i) => {
      const n = first + i;
      return { n, at: Math.min(Math.max(n * step, from), to) };
    },
  );
  return { step, lines, given, ...(exact && { exact }) };
}

const divisor = (a: number, b: number): number => (b ? divisor(b, a % b) : a);

/** A decimal without floating-point noise, with a real minus sign. */
export const decimal = (value: number) =>
  String(Number(value.toPrecision(10)) + 0).replaceAll("-", "−");

/** The number at the `n`th multiple of the step. */
export function written({ step, exact }: Ticks, n: number): Written {
  if (!exact || n === 0) return { text: decimal(n * step) };
  const { unit } = exact;
  const shared = divisor(Math.abs(n * exact.over), exact.under);
  const over = Math.abs(n * exact.over) / shared;
  const under = exact.under / shared;
  const sign = n < 0 ? "−" : "";
  const top = unit === "1" ? String(over) : `${over === 1 ? "" : over}π`;
  return under === 1
    ? { text: sign + top }
    : { sign, over: top, under: String(under) };
}

/** A written number on one line, as in `−3π/2`. */
export const inline = (number: Written) =>
  "text" in number
    ? number.text
    : `${number.sign}${number.over}/${number.under}`;

/**
 * How many grid lines apart numbers are, so that each has room: `needed` is
 * the least space between them, in grid lines.
 */
export function thinned(ticks: Ticks, needed: number): number {
  const { step, exact, given } = ticks;
  // Fractions halve, and other numbers count in ones, twos and fives.
  if (exact) return 2 ** Math.max(Math.ceil(Math.log2(needed)), 0);
  // Steps of 5, 0.5 and so on read better in tens and ones, unless they're
  // what was asked for.
  const inFives = /^5/.test(step.toExponential());
  const least = inFives && !given ? Math.max(needed, 2) : needed;
  for (let power = 1; ; power *= 10) {
    const found = (inFives ? [1, 2, 4] : [1, 2, 5]).find(
      (m) => m * power >= least,
    );
    if (found) return found * power;
  }
}
