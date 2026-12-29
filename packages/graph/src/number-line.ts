// Draws an image of a number line, with each row's set of numbers on it.
import { compileSet, type Scope, type SetSample } from "@bamboo-math/compute";
import type { Node } from "@bamboo-math/structs";
import type { Range } from "./plot.js";
import {
  arrowhead,
  circle,
  element,
  ink,
  straight,
  type Pixel,
} from "./svg.js";
import { lettering, line } from "./text.js";
import { thinned, written, type Ticks } from "./ticks.js";

/**
 * The part of a set of numbers in the window. An interval that goes past it
 * has its ends past it too.
 */
export type LineSet = Pick<SetSample, "intervals" | "crowded" | "dense"> & {
  readonly numbers: readonly number[];
};

export function lineSet(
  set: Node,
  scope: Scope,
  [low, high]: Range,
  /** How many numbers a pixel is. */
  step: number,
): LineSet {
  // A little past the window, for what goes on past it to be told from what
  // stops at its edge.
  const past = 2 * step;
  const sample = compileSet(set, scope)([low - past, high + past], step);
  const isIn = ({ from, to }: { readonly from: number; readonly to: number }) =>
    to >= low && from <= high;
  return {
    intervals: sample.intervals.filter(isIn),
    numbers: sample.numbers
      .map(({ at }) => at)
      .filter((at) => at >= low && at <= high),
    crowded: sample.crowded.filter(([from, to]) => isIn({ from, to })),
    dense: sample.dense.filter(isIn),
  };
}

export interface DrawnLine {
  readonly set: LineSet;
  readonly color: string;
  readonly label?: string;
}

/** The space at each end, for the arrows and the line's name. */
export const lineMargin = 36;
const laneHeight = 20;
const numberSize = 14;

/** Whether any of a set is a line, and not only separate numbers. */
const isLong = ({ intervals, crowded, dense }: LineSet) =>
  intervals.length + crowded.length + dense.length > 0;

/**
 * Which lane above the line each row is in. One with intervals has its own
 * when there are more than one, so that none hides another.
 */
function lanesOf(drawn: readonly DrawnLine[]): number[] {
  const alone = drawn.filter(({ set }) => isLong(set)).length <= 1;
  let next = 1;
  return drawn.map(({ set }) => (alone || !isLong(set) ? 0 : next++));
}

export function lineHeight(drawn: readonly DrawnLine[], ticks: Ticks): number {
  const tall = Math.max(
    ...ticks.lines.map(({ n }) => {
      const it = lettering(written(ticks, n), numberSize);
      return it.above + it.below;
    }),
    0,
  );
  return Math.ceil(48 + tall + laneHeight * Math.max(...lanesOf(drawn), 0));
}

export function drawLine(
  drawn: readonly DrawnLine[],
  window: Range,
  ticks: Ticks,
  style: { readonly numbers: boolean; readonly name: string | undefined },
  width: number,
): string[] {
  const lanes = lanesOf(drawn);
  const y = 24 + laneHeight * Math.max(...lanes, 0);
  const [left, right] = [lineMargin, width - lineMargin];
  const scale = (right - left) / (window[1] - window[0]);
  const px = (x: number) => left + (x - window[0]) * scale;
  const past = 14;

  const everyNumber = ticks.lines.map(({ n }) =>
    lettering(written(ticks, n), numberSize),
  );
  const every = thinned(
    ticks,
    (Math.max(...everyNumber.map((it) => it.width), 0) + 9) /
      (ticks.step * scale),
  );
  const marks = ticks.lines
    .map(({ at, n }) => {
      const size = n % every === 0 ? 7 : 4.5;
      return straight([px(at), y - size], [px(at), y + size]);
    })
    .join("");
  const numbers = ticks.lines
    .map(({ at, n }, i) => {
      if (!style.numbers || n % every !== 0) return "";
      const it = everyNumber[i]!;
      const back = n < 0 && "text" in written(ticks, n) ? 3 : 0;
      return it.at(px(at) - it.width / 2 - back, y + 14 + it.above);
    })
    .join("");

  const sets = drawn.flatMap(({ set, color, label }, i) => {
    const at = y - laneHeight * lanes[i]!;
    const parts: string[] = [];
    // What there's only some of, or too much of to tell apart, is lighter.
    for (const [from, to] of [
      ...set.crowded,
      ...set.dense.map((part) => [part.from, part.to] as const),
    ]) {
      const [start, end] = [
        Math.max(px(from), left - past),
        Math.min(px(to), right + past),
      ];
      parts.push(
        element("path", {
          d: straight([start, at], [end, at]),
          stroke: color,
          "stroke-width": 4.5,
          "stroke-opacity": 0.45,
        }),
      );
    }
    for (const { from, to } of set.intervals) {
      // One without an end goes on to an arrow past the window's.
      const start = from < window[0] ? left - past : px(from);
      const end = to > window[1] ? right + past : px(to);
      const arrows: Pixel[] = [];
      if (from < window[0]) arrows.push([-1, 0]);
      if (to > window[1]) arrows.push([1, 0]);
      parts.push(
        element("path", {
          d: straight(
            [from < window[0] ? start + 6 : start, at],
            [to > window[1] ? end - 6 : end, at],
          ),
          stroke: color,
          "stroke-width": 4.5,
        }),
        ...arrows.map((way) =>
          element("path", {
            d: arrowhead([way[0] < 0 ? start - 3 : end + 3, at], way),
            fill: color,
            stroke: color,
            "stroke-width": 2,
            "stroke-linejoin": "round",
          }),
        ),
      );
    }
    for (const { from, to, fromIncluded, toIncluded } of set.intervals) {
      if (from >= window[0] && fromIncluded !== undefined)
        parts.push(circle([px(from), at], color, !fromIncluded, 5));
      if (to <= window[1] && toIncluded !== undefined)
        parts.push(circle([px(to), at], color, !toIncluded, 5));
    }
    parts.push(...set.numbers.map((x) => circle([px(x), at], color, false, 5)));
    const [first] = [
      ...set.intervals.map(({ from }) => Math.max(from, window[0])),
      ...set.numbers,
      ...set.crowded.map(([from]) => Math.max(from, window[0])),
      ...set.dense.map(({ from }) => Math.max(from, window[0])),
    ].sort((a, b) => a - b);
    if (label && first !== undefined) {
      const it = line(label, 15);
      parts.push(
        element("path", {
          d: it.at(px(first) + 9, at - 12),
          fill: ink,
        }),
      );
    }
    return parts;
  });

  const name = style.name === undefined ? undefined : line(style.name, 17);
  const heads =
    arrowhead([left - past, y], [-1, 0]) + arrowhead([right + past, y], [1, 0]);
  return [
    element("path", {
      d: straight([left - past + 5, y], [right + past - 5, y]) + marks,
      stroke: ink,
      "stroke-width": 1.5,
    }),
    element("path", { d: heads, fill: ink }),
    ...sets,
    element("path", {
      d: numbers + (name ? name.at(right + past + 8, y - 1) : ""),
      fill: ink,
    }),
  ];
}
