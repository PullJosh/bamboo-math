import {
  bead,
  char,
  samePath,
  strandAt,
  type Bead,
  type LocatedNode,
  type Strand,
} from "@bamboo-math/strands";
import { charOf } from "../../strand-helpers.js";
import type { Rational } from "@bamboo-math/structs";
import type { Overlay } from "../../overlay.js";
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
  /** Its rational, as the parse located it. */
  located: LocatedNode<Rational>;
  /** Its beads: the rational's, or what's inside its brackets. */
  at: BeadRun;
  /** Names its overlay by where its digits start. */
  key: string;
  /** Its text, with `-` for a minus. */
  text: string;
}

/**
 * The plugin that lets the user drag any number
 * written in digits, such as `3`, `0.25` or `−1.5`, left or right to change
 * its value.
 *
 * Every 4 pixels of movement changes the number by one in its last written
 * place, so 3.14 steps by 0.01; with Shift held, steps are ten times smaller
 * and the number gains a decimal place. The pointer is hidden while dragging,
 * the new value is announced, and Escape cancels the drag. A click without
 * moving places the caret as usual, so the number can still be typed over. A
 * number that changes sign keeps the expression around it valid, so dragging
 * the 3 in `2−3` below zero gives `2+1`.
 *
 * Numbers are found in the parsed contents, so nothing is draggable without a
 * grammar. It isn't in {@link defaults}. Its styles are in
 * `@bamboo-math/input/dom/scrubbable-decimals.css`.
 */
export const scrubbableDecimals = definePlugin("scrubbableDecimals", () => {
  return {
    // A read-only input's numbers can't be dragged, so it shows nothing.
    overlays: ({ state, parsed, readOnly }) =>
      ((!readOnly && parsed?.nodes("rational")) || []).flatMap(
        (n): Overlay[] => {
          const number = writtenNumber(state.root, n);
          if (!number) return [];
          const { at, key, text, located } = number;
          return [
            {
              at,
              key,
              class: "bamboo-scrubbable-decimal",
              drag: {
                lockPointer: true,
                move(tx, { dx, shift }) {
                  const steps = Math.round(dx / pixelsPerStep);
                  const value = stepped(text, steps, shift);
                  // Written where the number was parsed from, in brackets if
                  // it needs them, as `(−3)^x`, and with its sign folded into
                  // the operator before it, as `2−3` becomes `2+1`.
                  const written = tx.replaceNode(located.path, charsOf(value), {
                    root: located.root,
                    flipOperator: true,
                  });
                  if (written) tx.announce(value.replace("-", "minus "));
                },
              },
            },
          ];
        },
      ),
  };
});

/**
 * The number a rational was written as, if it was written only in digits,
 * with a point or a minus or neither: not as a fraction, for one.
 */
function writtenNumber(
  root: Strand,
  located: LocatedNode<Rational>,
): WrittenNumber | undefined {
  const { inner } = located.range;
  // A number in brackets, as in `(−3)^x`, is what's inside them.
  const digits = inner ?? located.range;
  if (!samePath(digits.start.path, digits.end.path)) return undefined;
  const { path, start, end } = rangeAnchorOf(digits);
  const text = strandAt(root, path)
    .slice(start, end)
    .map((b) => charOf(b))
    .join("");
  if (!/^[-−]?(\d+\.?\d*|\.\d+)$/.test(text)) return undefined;
  return {
    located,
    at: inner ? rangeAnchorOf(inner) : located,
    key: JSON.stringify([path, start]),
    text: text.replace("−", "-"),
  };
}

/**
 * A number's text after moving it some steps of one in its last written
 * place, or of a tenth of that with `finer`, keeping as many places.
 */
export function stepped(text: string, steps: number, finer: boolean): string {
  const point = text.indexOf(".");
  const places = (point < 0 ? 0 : text.length - point - 1) + (finer ? 1 : 0);
  const scale = 10 ** places;
  const units = Math.round(Number(text) * scale) + steps;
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
