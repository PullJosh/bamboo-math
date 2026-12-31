import {
  bead,
  char,
  fraction,
  samePath,
  strandAt,
  type Bead,
  type LocatedNode,
  type PathStep,
  type Strand,
} from "@bamboo-math/strands";
import { charOf } from "../../strand-helpers.js";
import type { Rational } from "@bamboo-math/structs";
import type { Overlay } from "../../overlay.js";
import type { Transaction } from "../../transaction.js";
import { rangeAnchorOf, type BeadRun } from "../../view.js";
import { definePlugin } from "../../plugin.js";

// The `scrubbableDecimals` plugin (ADR 0032): every number written in digits can
// be dragged left and right to change its value, as in Blender. It's not in
// `defaults()`: an input author turns it on by putting it in the plugin
// list, and off by leaving it out. Its zones are styled by
// `scrubbable-decimals.css`, beside it. Numbers are found in the parsed contents,
// so it needs the input to have a grammar. From the keyboard, a number is
// changed by typing it.

/**
 * How far, in CSS pixels, the pointer moves to change a number by one step:
 * one in its last written place, so 3.14 steps by 0.01. Holding Shift takes
 * steps ten times smaller, writing one more place.
 */
const pixelsPerStep = 4;

/** A number written in digits, found in the parsed contents. */
interface WrittenNumber {
  /** Its beads. */
  at: BeadRun;
  /** Names its overlay by where its digits start. */
  key: string;
  /** Its text, with `-` for a minus. */
  text: string;
  /**
   * For a part of a mixed number, the least it can be dragged to. It takes
   * only whole steps, since with a decimal part it would read as a product.
   */
  mixedMin?: number;
  /** Writes a new value's beads in its place, or returns `false` if it can't. */
  write(tx: Transaction, value: Bead[]): boolean;
}

/**
 * Lets people change a number by dragging it left or right, as many design
 * tools do. It's a quick way to explore how a graph or a result changes with a
 * value.
 *
 * It isn't part of `defaults()`. Add it to your list of plugins, and import its
 * stylesheet, `@bamboo-math/input/dom/scrubbable-decimals.css`, beside
 * `defaults.css`. The input also needs a grammar, which it has unless you set
 * `grammar` to `null`.
 *
 * Every 4 pixels changes the number by one in its last decimal place, so 3 goes
 * to 4 and 3.14 goes to 3.15. Holding Shift makes the steps ten times smaller,
 * and adds a decimal place. The pointer is hidden during the drag, screen
 * readers hear the new value, and Escape cancels. A click without dragging
 * places the caret as usual.
 *
 * When a number changes sign, the math around it is adjusted to stay valid.
 * Dragging the 3 in 2−3 below zero gives 2+1.
 *
 * The numerator and denominator of a fraction are dragged separately, and so is
 * the whole part of a mixed number such as 3½. The parts of a mixed number only
 * take whole steps, the numerator stops at 0, and the denominator stops at 1,
 * so that it stays a mixed number.
 *
 * @example
 * ```ts
 * import { defaults, scrubbableDecimals } from "@bamboo-math/input";
 *
 * const plugins = [defaults(), scrubbableDecimals()];
 * ```
 */
export const scrubbableDecimals = definePlugin("scrubbableDecimals", () => {
  return {
    // A read-only input's numbers can't be dragged, so it shows nothing.
    overlays: ({ state, parsed, readOnly }) =>
      ((!readOnly && parsed?.nodes("rational")) || []).flatMap((n) =>
        writtenNumbers(state.root, n).map(
          ({ at, key, text, mixedMin, write }): Overlay => ({
            at,
            key,
            class: "bamboo-scrubbable-decimal",
            drag: {
              lockPointer: true,
              move(tx, { dx, shift }) {
                const steps = Math.round(dx / pixelsPerStep);
                const value = stepped(
                  text,
                  steps,
                  shift && mixedMin === undefined,
                  mixedMin,
                );
                if (write(tx, charsOf(value))) {
                  tx.announce(value.replace("-", "minus "));
                }
              },
            },
          }),
        ),
      ),
  };
});

/**
 * The numbers a rational was written with, each only in digits, with a point
 * or a minus or neither. A fraction of integers such as ½ is one rational
 * written with two, and a mixed number such as 3½ with three.
 */
function writtenNumbers(
  root: Strand,
  located: LocatedNode<Rational>,
): WrittenNumber[] {
  // A number in brackets, as in `(−3)^x`, is what's inside them.
  const range = located.range.inner ?? located.range;
  if (!samePath(range.start.path, range.end.path)) return [];
  const { path, start, end } = rangeAnchorOf(range);
  const strand = strandAt(root, path);
  const last = strand[end - 1];
  const inFraction = last?.type === fraction.name;
  const digitsEnd = inFraction ? end - 1 : end;
  const text = digitsIn(strand.slice(start, digitsEnd));
  const numbers: WrittenNumber[] = [];
  if (text !== undefined) {
    numbers.push({
      at: { path, start, end: digitsEnd },
      key: JSON.stringify([path, start]),
      text,
      ...(inFraction && { mixedMin: -Infinity }),
      write: (tx, value) =>
        fillsFractionSlot(root, path, start, end)
          ? writeSlot(tx, path, end, value)
          : // Written where the number was parsed from, in brackets if it
            // needs them, as `(−3)^x`, and with its sign folded into the
            // operator before it, as `2−3` becomes `2+1`. A mixed number
            // keeps its fraction.
            tx.replaceNode(
              located.path,
              [...value, ...strand.slice(digitsEnd, end)],
              { root: located.root, flipOperator: true },
            ),
    });
  }
  if (!inFraction) return numbers;
  const mixed = text !== undefined;
  for (const slot of ["numerator", "denominator"] as const) {
    const slotPath = [...path, { bead: end - 1, slot }];
    const beads = strandAt(root, slotPath);
    const slotText = digitsIn(beads);
    if (slotText === undefined) continue;
    numbers.push({
      at: { path: slotPath, start: 0, end: beads.length },
      key: JSON.stringify([slotPath, 0]),
      text: slotText,
      ...(mixed && { mixedMin: slot === "numerator" ? 0 : 1 }),
      write: (tx, value) => writeSlot(tx, slotPath, beads.length, value),
    });
  }
  return numbers;
}

/**
 * The number some beads write in digits, with `-` for a minus, or
 * `undefined` if they aren't just a number.
 */
function digitsIn(beads: readonly Bead[]): string | undefined {
  // A bead that isn't a char stands as a space, which no number has.
  const text = beads.map((b) => charOf(b) ?? " ").join("");
  return /^[-−]?(\d+\.?\d*|\.\d+)$/.test(text)
    ? text.replace("−", "-")
    : undefined;
}

/** Whether a run of beads is all of a fraction's numerator or denominator. */
function fillsFractionSlot(
  root: Strand,
  path: readonly PathStep[],
  start: number,
  end: number,
): boolean {
  const step = path.at(-1);
  return (
    step !== undefined &&
    strandAt(root, path.slice(0, -1))[step.bead]?.type === fraction.name &&
    start === 0 &&
    end === strandAt(root, path).length
  );
}

/**
 * Writes a number over all of a fraction's numerator or denominator. The bar
 * sets it apart, so it never needs brackets. `replaceNode` can't write it: ½
 * is one node, and 1 over 0 is a division that becomes one as the 0 changes.
 */
function writeSlot(
  tx: Transaction,
  path: readonly PathStep[],
  end: number,
  value: Bead[],
): boolean {
  tx.replaceRange({ path, start: 0, end }, value);
  return true;
}

/**
 * A number's text after moving it some steps of one in its last written
 * place, or of a tenth of that with `finer`, keeping as many places, and no
 * lower than `min`.
 */
export function stepped(
  text: string,
  steps: number,
  finer: boolean,
  min = -Infinity,
): string {
  const point = text.indexOf(".");
  const places = (point < 0 ? 0 : text.length - point - 1) + (finer ? 1 : 0);
  const scale = 10 ** places;
  const units = Math.max(Math.round(Number(text) * scale) + steps, min * scale);
  const sign = units < 0 ? "-" : "";
  const digits = String(Math.abs(units)).padStart(places + 1, "0");
  return places === 0
    ? `${sign}${digits}`
    : `${sign}${digits.slice(0, -places)}.${digits.slice(-places)}`;
}

/** Char beads for a number's text, with `−` for its minus. */
function charsOf(text: string): Bead[] {
  return [...text.replace("-", "−")].map((value) => bead(char, { value }));
}
