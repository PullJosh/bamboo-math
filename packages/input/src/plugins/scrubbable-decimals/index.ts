import {
  bead,
  char,
  charOf,
  samePath,
  strandAt,
  type Bead,
  type StructsParseResult,
  type Strand,
} from "@math-libraries/strands";
import {
  children,
  type Node,
  type PathStep as StructsPathStep,
} from "@math-libraries/structs";
import type { Overlay } from "../../overlay.js";
import type { RangeAnchor } from "../../view.js";
import { definePlugin } from "../../plugin.js";

// The `scrubbableDecimals` plugin (ADR 0032): every number written in digits can
// be dragged left and right to change its value, as in Blender. It's not in
// `defaults()`: an input author turns it on by putting it in the plugin
// list, and off by leaving it out. Its zones are styled by
// `scrubbable-decimals.css`, beside it. Numbers are found in the parsed contents,
// so it needs the input to have a grammar. From the keyboard, a number is
// changed by typing it.

/** Options for `scrubbableDecimals`. */
export interface ScrubbableDecimalsOptions {
  /**
   * How far, in CSS pixels, the pointer moves to change a number by one step:
   * one in its last written place, so 3.14 steps by 0.01. By default, 4.
   * Holding Shift takes steps ten times smaller, writing one more place.
   */
  pixelsPerStep?: number;
}

/** A number written in digits, found in the parsed contents. */
interface WrittenNumber {
  /** Its digits, inside any brackets around it. */
  range: RangeAnchor;
  /** Its text, with `-` for a minus. */
  text: string;
  /** The parse result's root it's in, and its structs path there. */
  root: Node;
  path: StructsPathStep[];
}

/**
 * Numbers that drag: each number written in digits, such as `3`, `0.25` or
 * `−1.5`, takes a drag left or right that changes its value, with the pointer
 * hidden. A click without moving places the caret as usual, so the number
 * can still be typed in. Escape cancels a drag.
 */
export const scrubbableDecimals = definePlugin(
  "scrubbableDecimals",
  (options: ScrubbableDecimalsOptions = {}) => {
    const pixelsPerStep = options.pixelsPerStep ?? 4;
    return {
      overlays: ({ state, parsed }) =>
        numbersIn(state.root, parsed).map(
          ({ range, text, root, path }): Overlay => ({
            at: range,
            key: JSON.stringify([range.path, range.start]),
            class: "math-scrubbable-decimal",
            drag: {
              lockPointer: true,
              move(tx, { dx, shift }) {
                const steps = Math.round(dx / pixelsPerStep);
                const value = stepped(text, steps, shift);
                // Written where the number was parsed from, in brackets if it
                // needs them, as `(−3)^x`, and with its sign folded into the
                // operator before it, as `2−3` becomes `2+1`.
                const written = tx.replaceNode(path, charsOf(value), {
                  root,
                  flipOperator: true,
                });
                if (written) tx.announce(value.replace("-", "minus "));
              },
            },
          }),
        ),
    };
  },
);

/**
 * Every number written only in digits, with a point or a minus or neither,
 * in the parsed contents, or in the pieces that parsed when the whole
 * didn't.
 */
function numbersIn(
  root: Strand,
  parsed: StructsParseResult | undefined,
): WrittenNumber[] {
  if (!parsed) return [];
  const roots = parsed.result
    ? [parsed.result]
    : parsed.fragments.map((fragment) => fragment.result);
  const found: WrittenNumber[] = [];
  const visit = (node: Node, path: StructsPathStep[], top: Node) => {
    if (node.kind === "rational") {
      const number = writtenNumber(root, parsed, path, top);
      if (number) found.push(number);
      return;
    }
    for (const [child, steps] of children(node)) {
      visit(child, [...path, ...steps], top);
    }
  };
  for (const top of roots) visit(top, [], top);
  return found;
}

/**
 * The number a rational was written as, if it was written only in digits,
 * with a point or a minus: not as a fraction, nor in brackets.
 */
function writtenNumber(
  root: Strand,
  parsed: StructsParseResult,
  path: StructsPathStep[],
  top: Node,
): WrittenNumber | undefined {
  const located = parsed.rangeAt(path, top);
  // A number in brackets, as in `(−3)^x`, is what's inside them.
  const digits = located?.inner ?? located;
  if (!digits || !samePath(digits.start.path, digits.end.path)) {
    return undefined;
  }
  const { path: strandPath, gap: start } = digits.start;
  const end = digits.end.gap;
  const text = strandAt(root, strandPath)
    .slice(start, end)
    .map((b) => charOf(b))
    .join("");
  if (!/^[-−]?(\d+\.?\d*|\.\d+)$/.test(text)) return undefined;
  return {
    range: { path: strandPath, start, end },
    text: text.replace("−", "-"),
    root: top,
    path,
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
