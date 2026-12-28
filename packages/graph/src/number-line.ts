// Draws an image of a number line, with each row's set of numbers on it.
import {
  elementsBetween,
  evaluateFloat,
  type Scope,
} from "@bamboo-math/compute";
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

export interface Interval {
  readonly from: number;
  readonly to: number;
  readonly fromClosed: boolean;
  readonly toClosed: boolean;
}

/** The part of a set of numbers in the window. */
export interface LineSet {
  readonly intervals: readonly Interval[];
  readonly numbers: readonly number[];
}

export function lineSet(
  set: Node,
  scope: Scope,
  [low, high]: Range,
  /** The most separate numbers that can be told apart. */
  most: number,
): LineSet {
  const intervals: Interval[] = [];
  const numbers: number[] = [];
  const collect = (part: Node) => {
    if (part.kind === "apply" && part.operator === "union") {
      part.args.forEach(collect);
    } else if (part.kind === "interval") {
      const from = evaluateFloat(part.lower, scope);
      const to = evaluateFloat(part.upper, scope);
      if (to < low || from > high) return;
      const { lowerClosed: fromClosed, upperClosed: toClosed } = part;
      intervals.push({ from, to, fromClosed, toClosed });
    } else if (part.kind === "constant" && part.name === "reals") {
      const ends = { fromClosed: false, toClosed: false };
      intervals.push({ from: -Infinity, to: Infinity, ...ends });
    } else {
      const found = elementsBetween(part, scope, low, high);
      if (found && found.length <= most) {
        numbers.push(...found.map(({ at }) => at));
      }
    }
  };
  collect(set);
  return { intervals, numbers };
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

/**
 * Which lane above the line each row is in. One with intervals has its own
 * when there are more than one, so that none hides another.
 */
function lanesOf(drawn: readonly DrawnLine[]): number[] {
  const alone = drawn.filter(({ set }) => set.intervals.length > 0).length <= 1;
  let next = 1;
  return drawn.map(({ set }) =>
    alone || set.intervals.length === 0 ? 0 : next++,
  );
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
    for (const { from, to, fromClosed, toClosed } of set.intervals) {
      if (from >= window[0])
        parts.push(circle([px(from), at], color, !fromClosed, 5));
      if (to <= window[1])
        parts.push(circle([px(to), at], color, !toClosed, 5));
    }
    parts.push(...set.numbers.map((x) => circle([px(x), at], color, false, 5)));
    const [first] = [
      ...set.intervals.map(({ from }) => Math.max(from, window[0])),
      ...set.numbers,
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
