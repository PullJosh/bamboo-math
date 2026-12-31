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

/**
 * A `DenseSurfaceSample` is one of the two surfaces that the points of a graph
 * such as `z = x^x` lie along where `x < 0`. The graph has points everywhere
 * near the surface, but only along certain curves on it.
 *
 * You get these from {@link compileDenseSurface}, which explains how to draw the
 * curves.
 */
export interface DenseSurfaceSample {
  /**
   * Which of the two surfaces this is. The graph has points on this one where the
   * exponent is a fraction with an odd denominator and, in lowest terms, a
   * numerator that's even or odd as this says.
   */
  readonly numerator: "even" | "odd";
  /**
   * The whole surface, as triangles. The graph's points are only on some curves
   * along it, so filling it in shows more than there is.
   */
  readonly surface: SurfaceSample;
  /**
   * The power's exponent at each vertex of `surface`, in order. Use it to find the
   * curves to draw: each one is where the exponent stays at one fraction that
   * `numerator` allows.
   */
  readonly exponents: Float64Array;
}

/**
 * A `DenseSheet` is one of the thin sheets that make up a solid such as
 * `y < x^x` where `x < 0`. That solid has a sheet at each of endlessly many
 * values of `x`, and nothing in between.
 *
 * You get a selection of them from {@link compileDenseSolid}. Draw each one's
 * `surface`.
 */
export interface DenseSheet {
  /**
   * Whether the numerator of this sheet's `exponent` is even or odd. This decides
   * the power's sign: in `y < x^x`, `x^x` is `|x|^x` on an even sheet and `−|x|^x`
   * on an odd one.
   */
  readonly numerator: "even" | "odd";
  /**
   * The value of the power's exponent, which is the same all over the sheet. It's
   * always a fraction with an odd denominator, since the graph has no points at
   * any other.
   */
  readonly exponent: number;
  /**
   * The variable that the third number of each of the surface's positions is for,
   * such as `"x"`. The first two numbers are the other two variables, in the order
   * you gave them. For `"x"` out of `["x", "y", "z"]`, a position is y, z, x.
   */
  readonly variable: string;
  /**
   * The sheet as triangles to draw. It ends where the condition stops holding.
   */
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
 * Prepares a 3D graph such as `z = x^x` for drawing where it's made of separate
 * curves instead of an unbroken surface. That happens where a negative number is
 * raised to a power that varies: here, where `x < 0`.
 *
 * You need this only for expressions with such a power, and only alongside
 * {@link compileSurface}, which draws the rest of the graph, such as where
 * `x > 0`. For anything else, it returns `undefined`.
 *
 * A negative number to a power has a real value only where the exponent is a
 * fraction with an odd denominator. (See {@link denseBranches}.) So take
 * `z = x^x/y`. At each `x` that's such a fraction, the graph has a whole curve,
 * a hyperbola. At any other negative `x`, it has nothing.
 *
 * There are endlessly many of these curves, so you choose which to draw. What
 * you get back is the two surfaces they lie on, one for exponents with an even
 * numerator and one for odd, with the exponent at every vertex. To draw some of
 * the curves, draw each surface only where its exponent is at certain fractions,
 * such as those of the form `numerator / 3 ** n` with an even or odd numerator to
 * match. A shader can do this for each pixel.
 *
 * @param node - The expression that gives the surface's height, such as `x^x/y`
 *   for `z = x^x/y`.
 * @param scope - The values of any other symbols and functions in it. Pass `{}`
 *   if there are none.
 * @param variables - The names of the two variables the height depends on, such
 *   as `["x", "y"]`.
 *
 * @returns `undefined` if the graph has no such part, or if
 * {@link denseBranches} reports a problem with it. Otherwise, a function that
 * takes the same arguments as the one from {@link compileSurface}:
 *
 * - `ranges`: the lowest and highest value of each variable, as in
 *   `{ x: [-5, 5], y: [-5, 5] }`.
 * - `step`: the distance between samples, or a list of places for each variable.
 * - `heights`: the lowest and highest values to include, as in `[-5, 5]`.
 *   Optional.
 *
 * It returns the two surfaces, with the one for even numerators first.
 *
 * @example
 * ```ts
 * import { compileDenseSurface } from "@bamboo-math/compute";
 * import { divide, power } from "@bamboo-math/structs";
 *
 * const surface = divide(power("x", "x"), "y");
 * const sample = compileDenseSurface(surface, {}, ["x", "y"])!;
 * const [even, odd] = sample({ x: [-5, 5], y: [-5, 5] }, 0.1, [-5, 5]);
 * // even.surface is z = |x|^x/y, and odd.surface is z = −|x|^x/y.
 * // The exponent is x here, so even.exponents has each vertex's x.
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
 * Prepares a 3D inequality such as `y < x^x` for drawing where its solutions are
 * separate thin sheets instead of a filled solid. That happens where a negative
 * number is raised to a power that varies: here, where `x < 0`.
 *
 * You need this only for inequalities with such a power, and only alongside
 * {@link compileSolid}, which draws the rest of the solid, such as where
 * `x > 0`. For anything else, it returns `undefined`.
 *
 * A negative number to a power has a real value only where the exponent is a
 * fraction with an odd denominator. (See {@link denseBranches}.) So in space,
 * `y < x^x` holds on half of a flat plane at each `x` that's such a fraction,
 * and nowhere in between. There are endlessly many of these sheets, so you get a
 * selection, evenly spread, that's enough to show the shape. Every sheet you get
 * is really part of the graph. Sheets don't slide along it as the ranges change,
 * though you may get more or fewer of them.
 *
 * @param condition - The inequality or other condition to draw, such as
 *   `y < x^x`.
 * @param scope - The values of any other symbols and functions in it. Pass `{}`
 *   if there are none.
 * @param variables - The names of the three variables, such as
 *   `["x", "y", "z"]`.
 *
 * @returns `undefined` if the solid has no such part, if {@link denseBranches}
 * reports a problem with it, or if the exponent can't be solved for any of the
 * variables. Otherwise, a function that takes:
 *
 * - `ranges`: the lowest and highest value of each variable, as in
 *   `{ x: [-5, 5], y: [-5, 5], z: [-5, 5] }`.
 * - `step`: the distance between samples across a sheet, or a list of places for
 *   each variable.
 * - `many`: about how many sheets to give for even numerators, and again for
 *   odd ones, if they filled the whole box. You get fewer when they fill only
 *   part of it. Optional, and `24` unless you give it.
 *
 * It returns the sheets to draw.
 *
 * @example
 * ```ts
 * import { compileDenseSolid } from "@bamboo-math/compute";
 * import { lt, power } from "@bamboo-math/structs";
 *
 * const solid = lt("y", power("x", "x"));
 * const sample = compileDenseSolid(solid, {}, ["x", "y", "z"])!;
 * const box = { x: [-5, 5], y: [-5, 5], z: [-5, 5] } as const;
 * for (const { variable, exponent, surface } of sample(box, 0.25)) {
 *   // variable is "x", and surface is flat, at x = exponent
 * }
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
