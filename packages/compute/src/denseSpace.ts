import {
  and,
  eq,
  rational,
  substitute,
  symbol,
  type Condition,
  type Node,
} from "@bamboo-math/structs";
import { denseBranches, type DenseBranch } from "./dense.js";
import { compileFloatOf } from "./float.js";
import { compileHolds } from "./holds.js";
import type { Scope } from "./scope.js";
import { solveFor } from "./solve.js";
import {
  compileSurface,
  type SurfaceSample,
  type SurfaceStep,
} from "./surface.js";

// Which branch a dense graph is on at a point, if any, depends only on the
// exponent there. So wherever the exponent stays the same, a graph is all
// there or all missing: a dense surface is made of whole curves along which
// the exponent is constant, and a dense solid of whole surfaces. x^x = yz is
// hyperbolas, one for each x that's a negative fraction with an odd
// denominator, and y < x^x is half-planes.
//
// There's one for every such fraction, so these pick some: enough to fill the
// view evenly, and each at an exponent that really gives points.

type Parity = DenseBranch["numerator"];

/** A dense surface sampled over a rectangle, by {@link compileDenseSurface}. */
export interface DenseSurfaceSample {
  /** The numerators of the exponents that give points on this branch. */
  readonly numerator: "even" | "odd";
  /** The branch, which the graph has points everywhere near but never fills. */
  readonly surface: SurfaceSample;
  /**
   * The exponent at each of the surface's vertices. The graph has the points
   * where it's a fraction with an odd denominator and a numerator of this
   * branch's parity.
   */
  readonly exponents: Float64Array;
}

/** One of the whole surfaces a dense solid is made of. */
export interface DenseSheet {
  /** The numerators of the exponents that give points on its branch. */
  readonly numerator: "even" | "odd";
  /**
   * The exponent all over it, a fraction with an odd denominator and a
   * numerator of its branch's parity.
   */
  readonly exponent: number;
  /**
   * The variable its `surface` gives the value of, from the other two, in
   * order.
   */
  readonly variable: string;
  /** The sheet, ending where the condition stops holding. */
  readonly surface: SurfaceSample;
}

/** How many digits base 3 a value has after those of the cell it's in. */
const digits = 5;
/** The deepest cells to look in, past which an exponent barely varies. */
const deepest = 24;

/** A number from 0 to 1 that looks random, the same for the same inputs. */
function hash(a: number, b: number, c: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** How many of `sorted` are less than `value`. */
function countBelow(sorted: ArrayLike<number>, value: number): number {
  let [low, high] = [0, sorted.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle]! < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** A fraction whose denominator is a power of 3. */
interface Exponent {
  readonly numerator: number;
  readonly denominator: number;
}

/**
 * Exponents that give points on a branch, spread as the values in `sorted` are,
 * with about `apart` of those from each to the next.
 *
 * The number line is cut in thirds again and again until few enough of the
 * values are in each cell, and each cell gives one fraction over a power of 3,
 * which is odd. A cell always gives the same one, so the curves stay where
 * they are as the view moves.
 */
function exponentsAmong(
  sorted: Float64Array,
  apart: number,
  parity: Parity,
): Exponent[] {
  if (sorted.length === 0) return [];
  const [low, high] = [sorted[0]!, sorted.at(-1)!];
  const top = Math.ceil(
    Math.log(Math.max(high - low, Math.abs(low), Math.abs(high), 1e-9)) /
      Math.log(3),
  );
  const found: Exponent[] = [];
  const odd = parity === "odd" ? 1 : 0;
  const look = (cell: number, power: number) => {
    const width = 3 ** power;
    const count =
      countBelow(sorted, (cell + 1) * width) - countBelow(sorted, cell * width);
    if (count === 0) return;
    if (count > apart) {
      if (top - power > deepest) return;
      for (let i = 0; i < 3; i++) look(3 * cell + i, power - 1);
      return;
    }
    // A cell with few values, as at an end, only gives one now and then.
    if (hash(cell, power, odd + 2) > (3 * count) / apart) return;
    let numerator =
      cell * 3 ** digits + Math.floor(hash(cell, power, odd) * 3 ** digits);
    // Beside one of the wrong parity is one of the right one.
    if (Math.abs(numerator % 2) !== odd) {
      numerator += numerator + 1 < (cell + 1) * 3 ** digits ? 1 : -1;
    }
    const by = power - digits;
    found.push(
      by >= 0
        ? { numerator: numerator * 3 ** by, denominator: 1 }
        : { numerator, denominator: 3 ** -by },
    );
  };
  const width = 3 ** top;
  for (let cell = Math.floor(low / width); cell * width <= high; cell++) {
    look(cell, top);
  }
  return found;
}

/** Sorted, and without those that aren't numbers. */
const sortedNumbers = (values: Iterable<number>) =>
  Float64Array.from([...values].filter(Number.isFinite)).sort();

/** What a scope holds but for `names`, which are given values instead. */
const without = (scope: Scope, names: readonly string[]): Scope =>
  Object.fromEntries(
    Object.entries(scope).filter(([name]) => !names.includes(name)),
  );

/**
 * Prepares the part of a surface that's only dense with points for drawing,
 * as `z = x^x` is where `x < 0`, and returns a function that samples it over a
 * rectangle, or `undefined` if there's no such part that {@link denseBranches}
 * can find.
 *
 * A dense surface is made of whole curves. Whether there's a point somewhere,
 * and on which branch, depends only on the exponent there, so along a curve
 * where that's constant either every point is on the graph or none is. For
 * `z = x^x/y` those are hyperbolas, one for each `x` that's a negative fraction
 * with an odd denominator. The function gives both branches, each as a surface
 * with the exponent at each vertex. To draw a curve, draw where the exponent is
 * a fraction such as `numerator / 3 ** n`, with a numerator of that branch's
 * parity.
 *
 * It's called as {@link compileSurface}'s is, with `(ranges, step, heights)`.
 *
 * What isn't dense, as where `x > 0`, is left to {@link compileSurface}.
 *
 * @example
 * ```ts
 * import { compileDenseSurface } from "@bamboo-math/compute";
 * import { divide, power } from "@bamboo-math/structs";
 *
 * const surface = divide(power("x", "x"), "y");
 * const sample = compileDenseSurface(surface, {}, ["x", "y"])!;
 * const [even, odd] = sample({ x: [-5, 5], y: [-5, 5] }, 0.1, [-5, 5]);
 * // even.surface → z = |x|^x/y, and even.exponents → the x of each vertex
 * ```
 */
export function compileDenseSurface(
  node: Node,
  scope: Scope,
  variables: readonly [string, string],
):
  | ((
      ranges: Readonly<Record<string, readonly [number, number]>>,
      step: SurfaceStep,
      heights?: readonly [number, number],
    ) => DenseSurfaceSample[])
  | undefined {
  const outer = without(scope, variables);
  const found = denseBranches(node, outer, variables);
  if (!found || "problem" in found) return undefined;
  const { branches, where } = found;
  const exponent = compileFloatOf(found.exponent, outer, variables);
  const samplers = branches.map((branch) =>
    compileSurface(branch.node, outer, variables, { where }),
  );
  return (ranges, step, heights) =>
    branches.map(({ numerator }, i) => {
      const surface = samplers[i]!(ranges, step, heights);
      const { positions } = surface;
      const exponents = new Float64Array(positions.length / 3);
      for (let v = 0; v < exponents.length; v++) {
        exponents[v] = exponent([positions[3 * v]!, positions[3 * v + 1]!]);
      }
      return { numerator, surface, exponents };
    });
}

/** How many places along each variable to look at the exponent at. */
const looks = 24;

/**
 * Prepares the part of a solid that's only dense with points for drawing, as
 * `y < x^x` is where `x < 0`, and returns a function that samples it inside a
 * box, or `undefined` if there's no such part that {@link denseBranches} can
 * find, or its exponent can't be solved for any of the variables.
 *
 * A dense solid is made of whole sheets. Whether a point is in it depends on
 * the exponent there, and otherwise only on whether the exponent's branch
 * holds, which is an ordinary condition. So the points with one exponent are a
 * sheet, cut off where the branch stops holding. For `y < x^x` those are
 * half-planes, one for each `x` that's a negative fraction with an odd
 * denominator. The function gives some of each branch's, evenly spread, at
 * exponents that do give points.
 *
 * It's called with `(ranges, step)`, as {@link compileSolid}'s is, and then
 * with about how `many` sheets of a branch that filled the box to give, 24
 * unless given. A
 * sheet stays where it is on the graph as the ranges move.
 *
 * What isn't dense, as where `x > 0`, is left to {@link compileSolid}.
 *
 * @example
 * ```ts
 * import { compileDenseSolid } from "@bamboo-math/compute";
 * import { lt, power } from "@bamboo-math/structs";
 *
 * const solid = lt("y", power("x", "x"));
 * const sample = compileDenseSolid(solid, {}, ["x", "y", "z"])!;
 * const box = { x: [-5, 5], y: [-5, 5], z: [-5, 5] } as const;
 * const [sheet] = sample(box, 0.25);
 * // sheet.variable → "x", which is sheet.exponent all over it
 * ```
 */
export function compileDenseSolid(
  condition: Node,
  scope: Scope,
  variables: readonly [string, string, string],
):
  | ((
      ranges: Readonly<Record<string, readonly [number, number]>>,
      step: SurfaceStep,
      many?: number,
    ) => DenseSheet[])
  | undefined {
  const outer = without(scope, variables);
  const found = denseBranches(condition, outer, variables);
  if (!found || "problem" in found) return undefined;
  // Each sheet is found by solving for where the exponent is a number, given
  // by a name nothing else has.
  const level = symbol("_exponent");
  const solved = variables
    .map((name) => ({ name, ...solveFor(eq(found.exponent, level), name) }))
    .filter(({ problem }) => !problem)
    .sort((a, b) => a.solutions.length - b.solutions.length)[0];
  if (!solved) return undefined;
  const { name: variable, solutions } = solved;
  const others = variables.filter((name) => name !== variable) as [
    string,
    string,
  ];
  const branches = found.branches.map(({ node, numerator }) => {
    const all = and(node as Condition, ...found.where);
    return { numerator, all, holds: compileHolds(all, outer, variables) };
  });
  const exponent = compileFloatOf(found.exponent, outer, variables);

  return (ranges, step, many = 24) => {
    const values = branches.map((): number[] => []);
    const place = [0, 0, 0] as [number, number, number];
    for (let n = 0; n < looks ** 3; n++) {
      // One at a random place in each of the boxes that fill the box.
      const cell = [n % looks, Math.floor(n / looks) % looks, n / looks ** 2];
      for (const [k, name] of variables.entries()) {
        const [from, to] = ranges[name]!;
        const part = (Math.floor(cell[k]!) + hash(n, k, 5)) / looks;
        place[k] = from + part * (to - from);
      }
      const value = exponent(place);
      for (const [i, { holds }] of branches.entries()) {
        if (holds(...place) === true) values[i]!.push(value);
      }
    }
    return branches.flatMap(({ all, numerator }, i) =>
      exponentsAmong(
        sortedNumbers(values[i]!),
        (2 * looks ** 3) / many,
        numerator,
      ).flatMap(({ numerator: p, denominator: q }) =>
        solutions.flatMap((solution): DenseSheet[] => {
          const at = rational(p, q);
          const sheet = substitute(solution, level, at);
          const surface = compileSurface(sheet, outer, others, {
            where: [substitute(all, variable, sheet) as Condition],
          })(ranges, step, ranges[variable]!);
          return surface.triangles.length > 0
            ? [{ numerator, exponent: p / q, variable, surface }]
            : [];
        }),
      ),
    );
  };
}
