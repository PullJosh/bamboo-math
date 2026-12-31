import {
  integer,
  substitute,
  subtract,
  type Node,
  type Relation,
} from "@bamboo-math/structs";
import { differenceField } from "./bounds.js";
import { compileFloat, compileFloatOf } from "./float.js";
import { compileKeyPoints } from "./keyPoints.js";
import type { Scope } from "./scope.js";
import { linesBetween, signChange, type SurfaceStep } from "./surface.js";
import { traceZeros } from "./trace.js";

// The points worth marking on an equation's curve that isn't solved for
// either variable: where it crosses an axis, and where it turns.

type Place = readonly [number, number];

/**
 * An `EquationKeyPoint` is a point worth marking on the curve of an equation such
 * as `x³ + y³ = 3xy`. You get them from {@link compileEquationKeyPoints}.
 *
 * Its `zeros` and `turns` say why it's marked: it's on an axis, or the curve
 * turns there, or both.
 */
export interface EquationKeyPoint {
  /**
   * Where the point is: the values of the two variables, in the order you gave
   * their names.
   */
  readonly at: Place;
  /**
   * The same two values as exact math, such as `√2`, to show to a reader. Either is
   * `undefined` when it isn't known. Only points on an axis can have both.
   */
  readonly exact: readonly [Node | undefined, Node | undefined];
  /**
   * The variables that are `0` here, which say which axis the point is on. For `x`
   * and `y`, `["y"]` means it's on the x-axis, and `["x", "y"]` means it's the
   * origin. It's empty for a point on neither axis.
   */
  readonly zeros: readonly string[];
  /**
   * The ways the curve turns here. Each has a `variable` and whether it reaches a
   * local `"max"` or `"min"`. For `x` and `y`, a highest point is a `max` of `y`,
   * and a leftmost one is a `min` of `x`. It's empty where the curve doesn't turn.
   */
  readonly turns: readonly {
    readonly variable: string;
    readonly kind: "max" | "min";
  }[];
}

/** How many places are tried across a turn before narrowing in on one. */
const tries = 8;
const ratio = (Math.sqrt(5) - 1) / 2;

/** Where `of` is lowest between `from` and `to`, and its value there. */
function lowest(
  of: (t: number) => number,
  from: number,
  to: number,
): { t: number; value: number } {
  const height = (t: number) => {
    const value = of(t);
    return Number.isNaN(value) ? Infinity : value;
  };
  const width = (to - from) / tries;
  let best = { t: from, value: height(from) };
  for (let i = 1; i <= tries; i++) {
    const t = i === tries ? to : from + i * width;
    const value = height(t);
    if (value < best.value) best = { t, value };
  }
  let [low, high] = [
    Math.max(best.t - width, from),
    Math.min(best.t + width, to),
  ];
  let [a, b] = [high - ratio * (high - low), low + ratio * (high - low)];
  let [atA, atB] = [height(a), height(b)];
  for (let i = 0; i < 36; i++) {
    if (atA < atB) {
      [high, b, atB] = [b, a, atA];
      a = high - ratio * (high - low);
      atA = height(a);
    } else {
      [low, a, atA] = [a, b, atB];
      b = low + ratio * (high - low);
      atB = height(b);
    }
  }
  const found = atA < atB ? { t: a, value: atA } : { t: b, value: atB };
  return found.value < best.value ? found : best;
}

/** A place on a line where one variable turns back, by its number there. */
interface Turn {
  readonly i: number;
  readonly kind: "max" | "min";
}

/** Where the variable numbered `v` turns back along a line. */
function turnsAlong(
  line: readonly Place[],
  v: 0 | 1,
  cells: Place,
): readonly Turn[] {
  const level = 1e-9 * cells[v];
  const turns: Turn[] = [];
  let going = 0;
  // Where it last moved to, before any stretch that's level.
  let since = 0;
  for (let i = 1; i < line.length; i++) {
    const by = line[i]![v] - line[since]![v];
    if (Math.abs(by) <= level) continue;
    const way = Math.sign(by);
    // One level for longer than a sample is flat, with no one highest place.
    const [from, to] = [line[since]![1 - v]!, line[i - 1]![1 - v]!];
    if (going !== 0 && way !== going && Math.abs(to - from) <= cells[1 - v]!) {
      const middle = Math.floor((since + i - 1) / 2);
      turns.push({ i: middle, kind: going > 0 ? "max" : "min" });
    }
    going = way;
    since = i;
  }
  return turns;
}

/**
 * The exact turn beside the one at `i` on a line. Past it the function has one
 * sign all across, and short of it the other sign between the curve's sides,
 * so it's where the lowest value across is 0.
 */
function refined(
  f: (u: number, v: number) => number,
  line: readonly Place[],
  { i, kind }: Turn,
  v: 0 | 1,
  cells: Place,
): Place | undefined {
  const t = v === 0 ? 1 : 0;
  const here = line[i]!;
  const out = kind === "max" ? 1 : -1;
  let [from, to] = [here[t], here[t]];
  let drop = Infinity;
  for (const way of [-1, 1]) {
    let j = i;
    while (
      line[j + way] &&
      out * (line[j]![v] - line[j + way]![v]) >= -1e-9 * cells[v] &&
      Math.abs(line[j]![t] - here[t]) < cells[t] &&
      Math.abs(line[j]![v] - here[v]) < cells[v]
    ) {
      j += way;
      from = Math.min(from, line[j]![t]);
      to = Math.max(to, line[j]![t]);
    }
    drop = Math.min(drop, Math.abs(line[j]![v] - here[v]));
  }
  if (!(from < to) || !(drop > 0)) return undefined;
  const at = (s: number, level: number) =>
    v === 1 ? f(s, level) : f(level, s);
  const past = (rise: number) => here[v] + out * rise;
  const sign = Math.sign(at(here[t], past(drop)));
  // A curve the function only touches 0 on has the same sign on both sides.
  if (!(sign * at(here[t], past(-drop / 2)) < 0)) return undefined;
  const across = (rise: number) =>
    lowest((s) => sign * at(s, past(rise)), from, to);
  let rise = drop;
  while (!(across(rise).value > 0)) {
    rise *= 2;
    if (rise > 2 * cells[v]) return undefined;
  }
  const span = rise + drop / 2;
  const [near] = signChange((k) => across(rise - k * span).value, 1e-12);
  const level = rise - near * span;
  const s = across(level).t;
  return v === 1 ? [s, past(level)] : [past(level), s];
}

/**
 * Finds the points worth marking on the curve of an equation such as
 * `x³ + y³ = 3xy`: where it crosses the axes, and its highest, lowest, leftmost
 * and rightmost points. Use it to put dots on a graph that people can hover or
 * click for coordinates.
 *
 * It's for equations that you can't write as `y = …` or `x = …`, whose curves
 * {@link compileRegion} draws. For one that you can, use
 * {@link compileKeyPoints}, which is faster and finds turning points exactly.
 *
 * Call `compileEquationKeyPoints` once per equation. It returns a function that
 * you call with the ranges that are in view and the distance between samples, as
 * in `keyPoints({ x: [-5, 5], y: [-5, 5] }, 0.1)`. You get back a list of
 * {@link EquationKeyPoint}s.
 *
 * Where the curve crosses an axis is solved for exactly when it can be. Turning
 * points are always found by sampling and then narrowing in, so they're very
 * close but never exact. It leaves out:
 *
 * - a turn smaller than `step`, which sampling can miss,
 * - a turn at a point where the curve also crosses itself,
 * - the turns of a curve where the equation's two sides touch without crossing,
 *   as in `sin(xy) = 1`.
 *
 * @param equation - The equation, such as `x³ + y³ = 3xy`.
 * @param scope - The values of any other symbols and functions in it, such as
 *   `{ a: 3 }` for `x³ + y³ = axy`. Pass `{}` if there are none.
 * @param variables - The names of the two variables, such as `["x", "y"]`. Their
 *   order is the order of the coordinates you get back.
 *
 * @returns A function that takes two arguments:
 *
 * - `ranges`: the lowest and highest value of each variable, as in
 *   `{ x: [-5, 5], y: [-5, 5] }`. It throws a `TypeError` if one is missing.
 * - `step`: the distance between samples. Use the same one that you draw the
 *   curve with. It can also list the places to sample at for each variable, as in
 *   `{ x: [0, 1, 4], y: [0, 2, 4] }`.
 *
 * @example
 * ```ts
 * import { compileEquationKeyPoints } from "@bamboo-math/compute";
 * import { add, eq, power } from "@bamboo-math/structs";
 *
 * // A rounded square, x⁴ + y⁴ = 16
 * const equation = eq(add(power("x", 4), power("y", 4)), 16);
 * const keyPoints = compileEquationKeyPoints(equation, {}, ["x", "y"]);
 * const [leftmost] = keyPoints({ x: [-5, 5], y: [-5, 5] }, 0.1);
 * leftmost?.at; // → [-2, 0]
 * leftmost?.zeros; // → ["y"], so it's on the x-axis
 * leftmost?.turns; // → [{ variable: "x", kind: "min" }]
 * ```
 */
export function compileEquationKeyPoints(
  equation: Relation,
  scope: Scope,
  variables: readonly [string, string],
): (
  ranges: Readonly<Record<string, readonly [number, number]>>,
  step: SurfaceStep,
) => EquationKeyPoint[] {
  // The variables are what the function is given, whatever the scope says.
  const outer = Object.fromEntries(
    Object.entries(scope).filter(([name]) => !variables.includes(name)),
  );
  const field = differenceField(equation, (side) =>
    compileFloatOf(side, outer, variables),
  );
  const f = (u: number, v: number) => field([u, v]);
  const difference = subtract(equation.operands[0]!, equation.operands[1]!);
  /** For each variable, where the curve is with the other at 0. */
  const onAxes = variables.map((name, i) => {
    const node = substitute(difference, variables[1 - i]!, integer(0));
    return {
      value: compileFloat(node, outer, name),
      points: compileKeyPoints(node, outer, name),
    };
  });

  return (ranges, step) => {
    const lines = variables.map((name) => {
      const range = ranges[name];
      const places = typeof step === "number" ? step : step[name];
      if (!range || places === undefined) {
        throw new TypeError(`The curve needs a range and step for ${name}.`);
      }
      return linesBetween(range[0], range[1], places);
    }) as [number[], number[]];
    const cells = lines.map(
      (line) => (line.at(-1)! - line[0]!) / (line.length - 1),
    ) as unknown as Place;
    const isIn = (place: Place) =>
      place.every((n, i) => n >= lines[i]![0]! && n <= lines[i]!.at(-1)!);

    const found: EquationKeyPoint[] = [];
    const add = (point: EquationKeyPoint) => {
      if (!isIn(point.at)) return;
      const known = found.findIndex(({ at }) =>
        at.every((n, i) => Math.abs(n - point.at[i]!) <= 1e-3 * cells[i]!),
      );
      if (known < 0) {
        found.push(point);
        return;
      }
      // The first found is the more exact.
      const { at, exact, zeros, turns } = found[known]!;
      found[known] = {
        at,
        exact: [exact[0] ?? point.exact[0], exact[1] ?? point.exact[1]],
        zeros: [...new Set([...zeros, ...point.zeros])],
        turns: [
          ...turns,
          ...point.turns.filter((turn) =>
            turns.every(({ variable }) => variable !== turn.variable),
          ),
        ],
      };
    };

    for (const [i, name] of variables.entries()) {
      const { value, points } = onAxes[i]!;
      const cell = cells[i]!;
      for (const { kinds, t, v, exactT } of points(
        { [name]: ranges[name]! },
        cell,
      )) {
        // One it only touches 0 at is a turn there, when it isn't solved for.
        const near = Math.max(
          Math.abs(value(t - cell)),
          Math.abs(value(t + cell)),
        );
        if (!kinds.includes("zero") && !(Math.abs(v) <= 1e-12 * near)) continue;
        const [at, exact] =
          i === 0
            ? ([
                [t, 0],
                [exactT, integer(0)],
              ] as const)
            : ([
                [0, t],
                [integer(0), exactT],
              ] as const);
        const zeros = [variables[1 - i]!, ...(t === 0 ? [name] : [])];
        add({ at, exact, zeros, turns: [] });
      }
    }

    const { lines: traced, areas } = traceZeros(f, ...lines);
    for (const line of traced) {
      const [first, last] = [line[0]!, line.at(-1)!];
      const isLoop = first[0] === last[0] && first[1] === last[1];
      // Around twice, for a turn where it starts.
      const all = isLoop ? [...line, ...line.slice(1)] : line;
      for (const v of [0, 1] as const) {
        const seen = new Set<number>();
        for (const turn of turnsAlong(all, v, cells)) {
          const once = isLoop ? turn.i % (line.length - 1) : turn.i;
          if (seen.has(once)) continue;
          seen.add(once);
          const at = refined(f, all, turn, v, cells);
          if (!at) continue;
          add({
            at,
            exact: [undefined, undefined],
            zeros: [],
            turns: [{ variable: variables[v], kind: turn.kind }],
          });
        }
      }
    }
    // Those among lines too close together to see aren't worth marking.
    const isCrowded = ({ at }: EquationKeyPoint) =>
      areas.some((area) =>
        at.every(
          (n, i) =>
            n >= area[0][i]! - cells[i]! && n <= area[1][i]! + cells[i]!,
        ),
      );
    const kept = areas.length > 0 ? found.filter((p) => !isCrowded(p)) : found;
    return kept.sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]);
  };
}
