import {
  and,
  equals,
  freeSymbols,
  not,
  subtract,
  symbolKey,
  type Condition,
  type Node,
  type Relation,
} from "@bamboo-math/structs";
import { denseBranches } from "./dense.js";
import { factor } from "./factor/index.js";
import { compileFloatOf } from "./float.js";
import { compileHolds, relationsOf } from "./holds.js";
import { inline } from "./inline.js";
import { limitNear } from "./nearby.js";
import { polynomialNode } from "./output.js";
import { polynomialOf, scaled, squareRootOf } from "./polynomial.js";
import { caseBoundaries, variantsOf, withCases } from "./pieces.js";
import * as Q from "./q.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";
import { mapChildren } from "./walk.js";
import { findWaves, through, type Waves } from "./waves.js";

// Sampling a surface z = f(x, y) for a graph. The plane is cut into
// triangles, and each triangle is cut again along the boundaries of the
// expression's restrictions, so the surface ends or breaks where it really
// does and not at the nearest sample. A boundary is where some expression is
// 0, and is found where that changes sign, by bisection. It's never solved
// for, so any boundary will do.

/**
 * A `SurfacePoint` is one place on a surface: the values of its two variables,
 * and the height there. For `z = x + y`, it's at `(at[0], at[1], v)`. You get
 * them in the lines and points of a {@link SurfaceSample}.
 */
export interface SurfacePoint {
  /**
   * The values of the surface's two variables, in the order you gave their names.
   */
  readonly at: readonly [number, number];
  /** The surface's height here. */
  readonly v: number;
}

/**
 * A `SurfaceSample` holds everything you need to draw a surface such as
 * `z = x² + y²`. You get one from the function that {@link compileSurface}
 * returns.
 *
 * Draw the surface from `positions`, `normals` and `triangles`. They're laid out
 * as graphics libraries expect: a list of vertices, and a list of which three
 * vertices make each triangle. The other properties are for surfaces that end,
 * break or wave very fast.
 */
export interface SurfaceSample {
  /**
   * The vertices, as three numbers each: the two variables, then the height.
   * Vertex `n` starts at index `3 * n`. Where the surface jumps, each side has
   * vertices of its own.
   */
  readonly positions: Float64Array;
  /**
   * The direction the surface faces at each vertex, for lighting it. There are
   * three numbers for each, in the same order as `positions`. Each is a unit
   * vector at right angles to the surface, on its upper side.
   */
  readonly normals: Float32Array;
  /**
   * The triangles, as three vertex numbers each. Seen from above, where the
   * height is greater, they go counterclockwise.
   */
  readonly triangles: Uint32Array;
  /**
   * The edges where the surface stops, as `√(1 − x² − y²)` does around the unit
   * circle, and both sides of a jump. Draw them as lines to outline the surface. A
   * line that closes on itself ends at the point it starts from. The edges where
   * your ranges or heights cut the surface off aren't listed.
   */
  readonly rims: readonly (readonly SurfacePoint[])[];
  /**
   * The lines where the surface runs off to ±∞ or jumps, as `1/(x − y)` does along
   * `x = y`. They have no height: each place is only the values of the two
   * variables. A line that closes on itself ends at the point it starts from.
   */
  readonly breaks: readonly (readonly (readonly [number, number])[])[];
  /**
   * Single points that stand apart from the rest of the surface. The whole graph
   * of `√(−x² − y²)` is one, at the origin.
   */
  readonly points: readonly SurfacePoint[];
  /**
   * Lines that stand apart from the rest of the surface. The whole graph of
   * `√(−(x − y)²)` is one, along `x = y`. A line that closes on itself ends at
   * the point it starts from.
   */
  readonly lines: readonly (readonly SurfacePoint[])[];
  /**
   * The space to fill where the surface goes up and down too fast for the samples
   * to show, as `sin(1000xy)` does. `triangles` leaves those places out. It stops
   * at the edges of your ranges and heights. It's missing when the surface has no
   * such places.
   */
  readonly filled?: FilledSpace;
}

/**
 * A `SurfaceStep` says how closely to sample a graph. You pass one to the
 * functions that {@link compileSurface}, {@link compileRegion},
 * {@link compileSolid} and {@link compileEquationKeyPoints} return.
 *
 * It's usually a number, the distance between samples: `0.1` samples each
 * variable at every multiple of `0.1`. For a grid that's finer in some places
 * than others, list the places to sample at under each variable's name, as in
 * `{ x: [0, 0.1, 0.2, 1, 2], y: [0, 1, 2] }`. The ends of the ranges are always
 * included.
 */
export type SurfaceStep = number | Readonly<Record<string, readonly number[]>>;

/**
 * A `FilledSpace` is a closed 3D shape that stands in for a surface with waves
 * too fast to draw, such as `z = sin(1000xy)`. The surface passes through
 * everywhere inside it, so draw it as a solid object.
 *
 * You get one as `filled` from {@link compileSurface} or {@link compileSolid}.
 * It's laid out like the rest of the sample: a list of vertices, and a list of
 * which three make each triangle.
 */
export interface FilledSpace {
  /**
   * The vertices, as three numbers each, in the same order as the sample's own
   * `positions`.
   */
  readonly positions: Float64Array;
  /**
   * The direction the shape faces at each vertex, for lighting it. There are three
   * numbers for each: a unit vector pointing outward.
   */
  readonly normals: Float32Array;
  /**
   * The triangles, as three vertex numbers each. Seen from outside, they go
   * counterclockwise.
   */
  readonly triangles: Uint32Array;
}

/** Options for {@link compileSurface}. */
export interface SurfaceOptions {
  /**
   * Conditions that limit where the surface is drawn, such as `x² + y² ≤ 1` for
   * only the part over the unit disc. The surface is cut off exactly where one
   * stops holding. All of them have to hold.
   */
  readonly where?: readonly Condition[];
}

/** Whether `node` is the number 0. */
const isZero = (node: Node) =>
  node.kind === "rational" && Number(node.numerator) === 0;

/**
 * Expressions that are 0 where `node` is and, where they can be, change sign
 * there: the factors of a product, without their powers. `(x − y)²` is 0
 * along a line but positive on both sides of it, and `x − y` changes sign.
 */
function signChanging(node: Node): Node[] {
  if (node.kind !== "apply") return [node];
  const [first] = node.args as [Node];
  switch (node.operator) {
    case "multiply":
      return node.args.flatMap(signChanging);
    case "negate":
    case "abs":
    case "power":
    case "root":
    case "divide":
      return signChanging(first);
    case "add": {
      // A square that's been multiplied out, which `factor` can miss.
      const terms = polynomialOf(node);
      const root = squareRootOf(terms) ?? squareRootOf(scaled(terms, Q.q(-1n)));
      return root ? signChanging(factor(polynomialNode(root))) : [node];
    }
    default:
      return [node];
  }
}

/**
 * The arguments of every `sign` in `node`, which jumps where they're 0, and of
 * every `abs`, which has a crease there.
 */
function turningArguments(node: Node): Node[] {
  if (node.kind === "call") return node.args.flatMap(turningArguments);
  if (node.kind !== "apply") return [];
  const inner = node.args.flatMap(turningArguments);
  return node.operator === "sign" || node.operator === "abs"
    ? [...inner, node.args[0]!]
    : inner;
}

/**
 * Equations along each place where a different case of a piecewise function in
 * `node` may start to hold, and the restrictions of each case's value.
 */
function caseRelations(
  node: Node,
  scope: Scope,
  variables: readonly string[],
): Relation[] {
  return variables.flatMap((variable) => {
    const written = withCases(node, scope, variable);
    if (!written) return [];
    const variants = variantsOf(written, variable) ?? [];
    return [
      ...(caseBoundaries(written, variable) ?? []),
      ...variants.flatMap((v) => restrictions(v, scope, variable)),
    ].flatMap(relationsOf);
  });
}

/** Expressions that are 0 along each place where `node` may stop, break or crease. */
function boundariesOf(
  node: Node,
  scope: Scope,
  variables: readonly string[],
  relations: readonly Relation[],
): Node[] {
  const edges = [...relations, ...caseRelations(node, scope, variables)];
  const zeros = edges.flatMap(({ operands }) =>
    operands
      .slice(1)
      .map((right, i) =>
        isZero(right) ? operands[i]! : subtract(operands[i]!, right),
      ),
  );
  zeros.push(...turningArguments(inline(node, scope, variables) ?? node));
  const found: Node[] = [];
  for (const part of zeros.flatMap((zero) => signChanging(factor(zero)))) {
    const varies = freeSymbols(part).some((s) =>
      variables.includes(symbolKey(s)),
    );
    if (varies && !found.some((other) => equals(other, part))) found.push(part);
  }
  return found;
}

/** Two neighboring operands of a relation, and how they must compare. */
interface Link {
  readonly left: Node;
  readonly right: Node;
  readonly operator: Relation["operators"][number];
}

/**
 * `node` where each of `links` has equal sides, if one side is a number: that
 * number in place of all of the other side, so `√(−x² − y²)` becomes `√0`.
 * Rounding could otherwise put it just past where `node` has a value.
 */
function whereEqual(node: Node, links: readonly Link[]): Node {
  const replaced = (n: Node): Node => {
    for (const { left, right } of links) {
      if (right.kind === "rational" && equals(left, n)) return right;
      if (left.kind === "rational" && equals(right, n)) return left;
    }
    return mapChildren(n, replaced);
  };
  return replaced(node);
}

/** The eight directions on a grid. */
const directions = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const;

/**
 * Whether the value of `of` at a place is only rounding away from 0, next to
 * its values `du` and `dv` away, or to how much it changes with no real move.
 */
function isRounding(
  of: (u: number, v: number) => number,
  u: number,
  v: number,
  du: number,
  dv: number,
): boolean {
  const here = of(u, v);
  let [size, noise] = [0, 0];
  for (const [i, j] of directions) {
    const beside = of(u + 1e-9 * i * du, v + 1e-9 * j * dv);
    noise = Math.max(noise, Math.abs(beside - here) || 0);
    size = Math.max(size, Math.abs(of(u + i * du, v + j * dv)) || 0);
  }
  return Math.abs(here) <= Math.max(1e-12 * size, 4 * noise);
}

/**
 * Where `of` comes nearest to 0 around a place, by Newton's method on its
 * slopes, which it reads from values `du` and `dv` away and then closer. It
 * finds the lowest place of a quadratic in one step.
 */
function nearestToZero(
  of: (u: number, v: number) => number,
  from: readonly [number, number],
  du: number,
  dv: number,
): [number, number] | undefined {
  let [u, v] = from;
  for (let i = 0, h = 1; i < 60; i++) {
    const at = (a: number, b: number) => of(u + a * h * du, v + b * h * dv);
    const here = at(0, 0);
    const [east, west, north, south] = [
      at(1, 0),
      at(-1, 0),
      at(0, 1),
      at(0, -1),
    ];
    const [gu, gv] = [(east - west) / 2, (north - south) / 2];
    const [guu, gvv] = [east + west - 2 * here, north + south - 2 * here];
    const guv = (at(1, 1) - at(1, -1) - at(-1, 1) + at(-1, -1)) / 4;
    const by = guu * gvv - guv * guv;
    const [a, b] = [(guv * gv - gvv * gu) / by, (guv * gu - guu * gv) / by];
    if (!Number.isFinite(a) || !Number.isFinite(b)) break;
    u += a * h * du;
    v += b * h * dv;
    if (Math.hypot(u - from[0], v - from[1]) > 3 * Math.hypot(du, dv)) return;
    if (Math.max(Math.abs(a), Math.abs(b)) * h < 1e-13) break;
    if (h > 1e-3) h /= 2;
  }
  return [u, v];
}

/** The places to sample at from `from` to `to`, both included. */
export function linesBetween(
  from: number,
  to: number,
  step: number | readonly number[],
): number[] {
  const inner: number[] = [];
  if (typeof step === "number") {
    if (!(step > 0)) throw new RangeError("The step must be over 0.");
    for (let k = Math.floor(from / step) + 1; k * step < to; k++) {
      inner.push(k * step);
    }
  } else inner.push(...step.filter((t) => t > from && t < to));
  const least = 1e-9 * (to - from);
  const lines = [from];
  for (const t of inner.sort((a, b) => a - b)) {
    if (t - lines.at(-1)! > least && to - t > least) lines.push(t);
  }
  return [...lines, to];
}

/** A few of the places to sample at just before and just after a range. */
function placesPast(
  [from, to]: readonly [number, number],
  step: number | readonly number[],
): [number[], number[]] {
  const few = 4;
  if (typeof step === "number") {
    const away = Array.from({ length: few }, (_, k) => (k + 1) * step);
    return [away.map((by) => from - by).reverse(), away.map((by) => to + by)];
  }
  const sorted = [...step].sort((a, b) => a - b);
  return [
    sorted.filter((t) => t < from).slice(-few),
    sorted.filter((t) => t > to).slice(0, few),
  ];
}

/** A corner of a piece of a triangle: a point, and the value it nears there. */
interface Corner {
  readonly p: number;
  readonly v: number;
  /** The point it's neared from the direction of, where that matters. */
  readonly toward?: number;
}

/** A side of a piece along a boundary, with the values at its ends. */
interface Side {
  readonly ends: readonly [Corner, Corner];
  /** About how far apart values are on the piece, to compare them by. */
  readonly spread: number;
}

/** One number for the side between two points, whichever is first. */
const sideKey = (p: number, q: number) =>
  Math.min(p, q) * 2 ** 26 + Math.max(p, q);

/**
 * Where `of`, over 0 at 0 and under it at 1, changes sign: the places on
 * either side, within `tolerance` of each other. It guesses from the values,
 * and halves the stretch whenever a guess doesn't help.
 */
export function signChange(
  of: (t: number) => number,
  tolerance: number,
): [number, number] {
  let [near, far] = [0, 1];
  let [atNear, atFar] = [of(0), of(1)];
  let halve = false;
  for (let i = 0; i < 100; i++) {
    const middle = (near + far) / 2;
    if (middle <= near || middle >= far) break;
    const before = far - near;
    const guess = near + (before * atNear) / (atNear - atFar);
    // Just past the guess, so the change is closed in on from both sides.
    const past = guess + (guess < middle ? 1 : -1) * 1e-3 * before ** 1.5;
    const t = !halve && past > near && past < far ? past : middle;
    const value = of(t);
    if (value === 0) return [t, t];
    if (value > 0) [near, atNear] = [t, value];
    else [far, atFar] = [t, value];
    if (far - near < tolerance) break;
    halve = !(far - near < before / 4);
  }
  return [near, far];
}

/**
 * Turns an expression in two variables, such as `x² + y²`, into triangles for
 * drawing the 3D graph `z = x² + y²`. The triangles are in typed arrays that
 * suit WebGL, WebGPU or a library such as Three.js.
 *
 * Call `compileSurface` once per expression. It returns a function that you call
 * with the ranges that are in view and the distance between samples, as in
 * `sample({ x: [-5, 5], y: [-5, 5] }, 0.1, [-5, 5])`. Call that again whenever
 * the view changes.
 *
 * You get back a {@link SurfaceSample}. Its `positions`, `normals` and
 * `triangles` draw the surface. It also lists lines you may want to draw on top,
 * such as the surface's edges.
 *
 * The surface ends and breaks where it really does, not at the nearest sample.
 * `√(1 − x² − y²)` stops exactly at the unit circle, and `1/(x − y)` splits in
 * two along `x = y`. Creases from absolute values are kept sharp, and a piecewise
 * function is cut where its cases change. There are two special cases:
 *
 * - A surface that's only missing a line or a point, as `x²/x` is along `x = 0`,
 *   is drawn without a gap.
 * - Where the height depends on which way you approach a point, as for `x/y` at
 *   the origin, the surface goes straight up and down there, from the lowest of
 *   those heights to the highest.
 *
 * **What the samples can miss.** Edges and breaks are found between neighboring
 * samples, so anything narrower than `step` can be missed. So can a place the
 * surface runs off to ±∞ where the denominator touches 0 without crossing it and
 * doesn't factor, as in `1/(1 − cos x)`.
 *
 * **Surfaces that wave too fast.** `sin(1000xy)` goes up and down many times
 * between one sample and the next. There, you get the whole space the waves pass
 * through as `filled`, from their lowest height to their highest.
 *
 * **Surfaces that aren't solid.** Where a negative number is raised to a power
 * that varies, as in `z = x^x` where `x < 0`, the graph is only separate curves.
 * Those parts are left out, and {@link compileDenseSurface} draws them.
 *
 * For an equation that isn't solved for one variable, such as
 * `x² + y² + z² = 9`, use {@link compileSolid}.
 *
 * @param node - The expression that gives the surface's height, such as `xy` for
 *   the surface `z = xy`. Pass only the expression, not the equation.
 *   Build it with functions such as `multiply` from `@bamboo-math/structs`, or
 *   parse math that someone typed.
 * @param scope - The values of any other symbols and functions in the
 *   expression, such as `{ a: 2 }` for `axy`. Pass `{}` if there are none.
 * @param variables - The names of the two variables the height depends on, such
 *   as `["x", "y"]`. Their order is the order of the coordinates you get back.
 * @param options - Extra settings, which most surfaces don't need.
 *
 * @returns A function that takes three arguments:
 *
 * - `ranges`: the lowest and highest value of each variable, as in
 *   `{ x: [-5, 5], y: [-5, 5] }`. It throws a `TypeError` if one is missing.
 * - `step`: the distance between samples. A smaller one gives a smoother surface
 *   and more triangles: `0.1` over a range of 10 is a grid of 100 by 100. For a
 *   grid that's finer in some places, list the places to sample at for each
 *   variable instead, as in `{ x: [0, 1, 4], y: [0, 2, 4] }`.
 * - `heights`: the lowest and highest values to include, as in `[-5, 5]`. The
 *   surface is cut off exactly there. It's optional, but without it, a surface
 *   that runs off to ±∞ has infinite positions, which can't be drawn.
 *
 * @example
 * ```ts
 * import { compileSurface } from "@bamboo-math/compute";
 * import { divide, subtract } from "@bamboo-math/structs";
 *
 * const sample = compileSurface(divide(1, subtract("x", "y")), {}, ["x", "y"]);
 * const { positions, normals, triangles, breaks } = sample(
 *   { x: [-5, 5], y: [-5, 5] },
 *   0.1,
 *   [-5, 5],
 * );
 * breaks.length; // → 1, the line from (-5, -5) to (5, 5)
 *
 * // The corners of the first triangle, each as x, y, z:
 * [0, 1, 2].map((k) => {
 *   const vertex = triangles[k]!;
 *   return positions.slice(3 * vertex, 3 * vertex + 3);
 * });
 * ```
 */
export function compileSurface(
  node: Node,
  scope: Scope,
  variables: readonly [string, string],
  { where = [] }: SurfaceOptions = {},
): (
  ranges: Readonly<Record<string, readonly [number, number]>>,
  step: SurfaceStep,
  heights?: readonly [number, number],
) => SurfaceSample {
  // The variables are what the function is given, whatever the scope says.
  const outer = Object.fromEntries(
    Object.entries(scope).filter(([name]) => !variables.includes(name)),
  );
  const relations: Relation[] = [];
  for (const variable of variables) {
    for (const relation of restrictions(node, outer, variable)) {
      if (!relations.some((r) => equals(r, relation))) relations.push(relation);
    }
  }
  const place = [0, 0];
  const compile = (of: Node) => {
    const compiled = compileFloatOf(of, outer, variables);
    return (a: number, b: number) => {
      place[0] = a;
      place[1] = b;
      return compiled(place);
    };
  };
  const f = compile(node);
  // Sampled, a dense part would seem whole where the grid has whole numbers.
  const found = denseBranches(node, outer, variables);
  const dense = found && "branches" in found ? found.where : undefined;
  const drawnWhere = dense ? [...where, not(and(...dense))] : where;
  const limits = drawnWhere
    .flatMap(relationsOf)
    .map((r) => (inline(r, outer, variables) ?? r) as Relation);
  const zeros = boundariesOf(node, outer, variables, [
    ...relations,
    ...limits,
  ]).map(compile);
  const tests = [...relations, ...drawnWhere].map((condition) =>
    compileHolds(condition, outer, variables),
  );
  const inDomain = (a: number, b: number) =>
    tests.every((test) => test(a, b) === true);

  // Where the surface only touches a bound of its domain, rounding decides what
  // the tests say, so within rounding of a bound counts as on it.
  const links = relations.flatMap(({ operands, operators }) =>
    operators.map((operator, i) => {
      const [left, right] = [operands[i]!, operands[i + 1]!];
      const of = compile(subtract(left, right));
      return { left, right, operator, of };
    }),
  );
  const isDrawn = drawnWhere.map((condition) =>
    compileHolds(condition, outer, variables),
  );
  const inlined = inline(node, outer, variables) ?? node;
  const valuesOn = new Map<string, (a: number, b: number) => number>();
  const touches = (a: number, b: number, du: number, dv: number) => {
    const on = links.map(({ of }) => isRounding(of, a, b, du, dv));
    const holds = links.every(({ operator, of }, i) => {
      if (on[i]) return operator === "le" || operator === "ge";
      if (operator === "ne") return true;
      const isLess = operator === "le" || operator === "lt";
      return isLess ? of(a, b) < 0 : of(a, b) > 0;
    });
    if (!holds || !isDrawn.every((test) => test(a, b) === true)) return NaN;
    const key = on.join();
    let valueOn = valuesOn.get(key);
    if (!valueOn) {
      const equal = links.filter((_, i) => on[i]);
      valueOn = compile(whereEqual(inlined, equal));
      valuesOn.set(key, valueOn);
    }
    return valueOn(a, b);
  };

  return (ranges, step, heights) => {
    // Waves are looked for past the edges too, so that surfaces sampled over
    // ranges side by side meet.
    const past: number[] = [];
    const wide: number[][] = [];
    const [us, vs] = variables.map((name) => {
      const range = ranges[name];
      const lines = typeof step === "number" ? step : step[name];
      if (!range || lines === undefined) {
        throw new TypeError(`The surface needs a range and step for ${name}.`);
      }
      const own = linesBetween(range[0], range[1], lines);
      const [before, after] = placesPast(range, lines);
      past.push(before.length);
      wide.push([...before, ...own, ...after]);
      return own;
    }) as [number[], number[]];
    const grid = { f, zeros, inDomain, touches, us, vs, heights };
    const drawnAt = ([a, b]: readonly number[]) => {
      const value = f(a!, b!);
      return limits.length === 0 || inDomain(a!, b!) ? value : NaN;
    };
    const [wideU, wideV] = wide as [number[], number[]];
    const values = new Float64Array(wideU.length * wideV.length);
    let g = 0;
    for (const u of wideU) for (const v of wideV) values[g++] = drawnAt([u, v]);
    const all = findWaves(drawnAt, wide, values);
    const inRange = <T extends Uint8Array | Float64Array>(of: T) => {
      const own = of.slice(0, us.length * vs.length) as T;
      for (let p = 0; p < own.length; p++) {
        const [i, j] = [Math.floor(p / vs.length), p % vs.length];
        own[p] = of[(i + past[0]!) * wideV.length + j + past[1]!]!;
      }
      return own;
    };
    const waves = all && {
      cells: inRange(all.cells),
      low: inRange(all.low),
      high: inRange(all.high),
    };
    // At the ends there are only points, and no cells.
    waves?.cells.forEach((_, p) => {
      if (p % vs.length === vs.length - 1 || p >= (us.length - 1) * vs.length) {
        waves.cells[p] = 0;
      }
    });
    const isFound = waves?.cells.includes(1);
    return waves && isFound ? filledWaves(grid, waves) : sampleGrid(grid);
  };
}

/** What {@link sampleGrid} samples. */
interface Grid {
  readonly f: (a: number, b: number) => number;
  /** Each is 0 along a boundary. */
  readonly zeros: readonly ((a: number, b: number) => number)[];
  readonly inDomain: (a: number, b: number) => boolean;
  /**
   * The value at a place on a boundary, allowing for rounding, or NaN for
   * none. `du` and `dv` are about how far it is to the next places sampled.
   */
  readonly touches: (a: number, b: number, du: number, dv: number) => number;
  readonly us: readonly number[];
  readonly vs: readonly number[];
  readonly heights: readonly [number, number] | undefined;
  /** Whether to leave out the cell with this first grid point. */
  readonly leavesOut?: (g: number) => boolean;
}

/**
 * Samples a surface with waves too fast for its grid. Where they are, the
 * space they fill is between two more surfaces, along the highest and lowest
 * it goes, with walls around the edges.
 */
function filledWaves(grid: Grid, { cells, low, high }: Waves): SurfaceSample {
  const { us, vs, heights, zeros, inDomain } = grid;
  const [nu, nv] = [us.length, vs.length];
  const calm = sampleGrid({ ...grid, leavesOut: (g) => cells[g] === 1 });

  // Boundaries that are as fast as the waves, as those of √sin(1000xy) are,
  // aren't edges of the space they fill.
  let [crossed, all] = [0, 0];
  for (let g = 0; g < cells.length; g++) {
    if (!cells[g]) continue;
    all++;
    const [i, j] = [Math.floor(g / nv), g % nv];
    for (const zero of zeros) {
      const signs = [0, 1, 2, 3].map((c) =>
        Math.sign(zero(us[i + (c & 1)]!, vs[j + (c >> 1)]!)),
      );
      if (new Set(signs).size < 2) continue;
      crossed++;
      break;
    }
  }
  const isEdged = crossed <= 0.2 * all;
  const [bottom, top] = heights ?? [-Infinity, Infinity];
  const ends = [low, high].map((values) => {
    const within = values.map((v) => Math.min(Math.max(v, bottom), top));
    const at = through([us, vs], within);
    return (u: number, v: number) => at([u, v]);
  }) as [Grid["f"], Grid["f"]];
  /** Whether the space in a cell is all past the heights. */
  const isPast = (g: number) => {
    const corners = [g, g + 1, g + nv, g + nv + 1];
    return (
      corners.every((p) => low[p]! >= top) ||
      corners.every((p) => high[p]! <= bottom)
    );
  };
  const outsides = ends.map((f) =>
    sampleGrid({
      ...grid,
      f,
      ...(!isEdged && { zeros: [], inDomain: () => true }),
      heights: undefined,
      leavesOut: (g) => cells[g] !== 1 || isPast(g),
    }),
  );

  // The walls: beside cells that are calm, and along the rims.
  const positions: number[] = [];
  const normals: number[] = [];
  const triangles: number[] = [];
  /** Adds a wall from `a` to `b`, with the space to its left. */
  const addWall = (
    a: readonly [number, number],
    b: readonly [number, number],
  ) => {
    const [du, dv] = [b[0] - a[0], b[1] - a[1]];
    const length = Math.hypot(du, dv);
    if (!(length > 0)) return;
    const from = positions.length / 3;
    const corners = [a, b].flatMap(([u, v]) =>
      ends.map((end) => [u, v, end(u, v)]),
    );
    if (corners.some(([, , v]) => !Number.isFinite(v))) return;
    for (const corner of corners) {
      positions.push(...corner);
      normals.push(dv / length, -du / length, 0);
    }
    triangles.push(from, from + 2, from + 1, from + 1, from + 2, from + 3);
  };
  const isIn = (i: number, j: number) => {
    if (i < 0 || j < 0 || i + 1 >= nu || j + 1 >= nv) return false;
    return cells[i * nv + j] === 1 && !isPast(i * nv + j);
  };
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const here = [us[i]!, vs[j]!] as const;
      if (isEdged && !inDomain(...here)) continue;
      const own = isIn(i, j);
      if (own !== isIn(i - 1, j)) {
        const next = [us[i]!, vs[j + 1]!] as const;
        if (own) addWall(next, here);
        else addWall(here, next);
      }
      if (own !== isIn(i, j - 1)) {
        const next = [us[i + 1]!, vs[j]!] as const;
        if (own) addWall(here, next);
        else addWall(next, here);
      }
    }
  }
  for (const rim of outsides[1]!.rims) {
    for (const [i, { at: b }] of rim.entries()) {
      if (i === 0) continue;
      const a = rim[i - 1]!.at;
      const [du, dv] = [b[0] - a[0], b[1] - a[1]];
      const isLeft = [1e-3, 1e-2, 0.1].some((by) => {
        const [u, v] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const left = inDomain(u - by * dv, v + by * du);
        return left && !inDomain(u + by * dv, v - by * du);
      });
      if (isLeft) addWall(a, b);
      else addWall(b, a);
    }
  }

  // The lowest is seen from below.
  const [under, over] = outsides as [SurfaceSample, SurfaceSample];
  const turned = under.triangles.map(
    (_, i, from) => from[i - (i % 3) + [0, 2, 1][i % 3]!]!,
  );
  const parts = [
    { ...under, normals: under.normals.map((n) => -n), triangles: turned },
    over,
    { positions, normals, triangles },
  ];
  let before = 0;
  const numbered = parts.flatMap((part) => {
    const moved = Array.from(part.triangles, (p) => p + before);
    before += part.positions.length / 3;
    return moved;
  });
  if (numbered.length === 0) return calm;
  return {
    ...calm,
    filled: {
      positions: Float64Array.from(
        parts.flatMap((p) => Array.from(p.positions)),
      ),
      normals: Float32Array.from(parts.flatMap((p) => Array.from(p.normals))),
      triangles: Uint32Array.from(numbered),
    },
  };
}

/** Samples `f` on the grid of lines at `us` and `vs`. */
function sampleGrid({
  f,
  zeros,
  inDomain,
  touches,
  us,
  vs,
  heights,
  leavesOut,
}: Grid): SurfaceSample {
  const [low, high] = heights ?? [-Infinity, Infinity];
  const [nu, nv] = [us.length, vs.length];

  // Points of the plane: the grid's, then those found on boundaries. Each has
  // a sign for every boundary's expression, 0 for on it. The last sign is for
  // the edge of where there are values, when no restriction says where it is.
  const width = zeros.length + 1;
  const edge = zeros.length;
  const pointU: number[] = [];
  const pointV: number[] = [];
  const signs: number[] = [];
  const values = new Float64Array(nu * nv);
  for (const u of us) {
    for (const v of vs) {
      values[pointU.length] = f(u, v);
      pointU.push(u);
      pointV.push(v);
    }
  }
  const signAt = (p: number, k: number) => signs[p * width + k]!;

  // Each boundary's expression at each point, and the grid's signs. A value
  // that's only rounding away from 0 is 0.
  const zeroValues = zeros.map((zero) =>
    pointU.map((u, p) => zero(u, pointV[p]!)),
  );
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const p = i * nv + j;
      for (const each of zeroValues) {
        let around = 0;
        if (i > 0) around = Math.max(around, Math.abs(each[p - nv]!) || 0);
        if (j > 0) around = Math.max(around, Math.abs(each[p - 1]!) || 0);
        if (i + 1 < nu) around = Math.max(around, Math.abs(each[p + nv]!) || 0);
        if (j + 1 < nv) around = Math.max(around, Math.abs(each[p + 1]!) || 0);
        signs.push(signOf(each[p]!, around));
      }
      signs.push(1);
    }
  }

  /** The place a part `t` of the way from `p` to `q`. */
  const between = (p: number, q: number, t: number): [number, number] => [
    pointU[p]! + t * (pointU[q]! - pointU[p]!),
    pointV[p]! + t * (pointV[q]! - pointV[p]!),
  ];

  /** A new point between `p` and `q`, and its signs. */
  const addPoint = (p: number, q: number, t: number, on?: number): number => {
    const [u, v] = between(p, q, t);
    const added = pointU.length;
    pointU.push(u);
    pointV.push(v);
    for (const [k, zero] of zeros.entries()) {
      const [atP, atQ] = [signAt(p, k), signAt(q, k)];
      if (k === on || (atP === 0 && atQ === 0)) {
        zeroValues[k]!.push(0);
        signs.push(0);
        continue;
      }
      const around = Math.max(
        Math.abs(zeroValues[k]![p]!) || 0,
        Math.abs(zeroValues[k]![q]!) || 0,
      );
      const value = zero(u, v);
      zeroValues[k]!.push(value);
      signs.push(signOf(value, around));
    }
    const alongEdge = signAt(p, edge) === 0 && signAt(q, edge) === 0;
    signs.push(on === edge || alongEdge ? 0 : 1);
    return added;
  };

  // Triangles that share a side cut it at the same point, so each kind of cut
  // remembers where it cut each side.
  const cuts = {
    zeros: zeros.map(() => new Map<number, number>()),
    edge: new Map<number, number>(),
    high: new Map<number, number>(),
    low: new Map<number, number>(),
  };
  /**
   * The point between `p` and `q` where `of` changes sign, on boundary `on`
   * if it's one. It's over 0 at `p`; no value counts as under 0.
   */
  const crossing = (
    known: Map<number, number>,
    p: number,
    q: number,
    of: (u: number, v: number) => number,
    on?: number,
  ): number => {
    const key = sideKey(p, q);
    const before = known.get(key);
    if (before !== undefined) return before;
    const [u, v] = [pointU[p]!, pointV[p]!];
    const [du, dv] = [pointU[q]! - u, pointV[q]! - v];
    const [near, far] = signChange(
      (t) => of(u + t * du, v + t * dv),
      // Where the heights cut it off only has to look right.
      on === undefined ? 1e-9 : 1e-16,
    );
    // Of the two, one with a value is the better one.
    const t = Number.isFinite(f(u + near * du, v + near * dv)) ? near : far;
    const found = addPoint(p, q, t, on);
    known.set(key, found);
    return found;
  };

  /** The piece of `polygon` whose points have sign `side` for `k`, or are on it. */
  const onSide = (polygon: readonly number[], k: number, side: number) =>
    polygon.flatMap((p, i) => {
      const q = polygon[(i + 1) % polygon.length]!;
      const [atP, atQ] = [signAt(p, k), signAt(q, k)];
      const kept = atP === 0 || atP === side ? [p] : [];
      if (atP * atQ < 0) {
        const zero = zeros[k]!;
        const of = (u: number, v: number) => atP * zero(u, v);
        kept.push(crossing(cuts.zeros[k]!, p, q, of, k));
      }
      return kept;
    });

  const isBoundary = (p: number) => {
    for (let k = 0; k < zeros.length; k++) if (signAt(p, k) === 0) return true;
    return false;
  };
  /** Whether both points are on one boundary. */
  const alongBoundary = (p: number, q: number) => {
    for (let k = 0; k < width; k++) {
      if (signAt(p, k) === 0 && signAt(q, k) === 0) return true;
    }
    return false;
  };

  /**
   * A place inside a piece, on the same side of every boundary as the piece:
   * its middle, unless a boundary that passes through its corners bulges in
   * past there.
   */
  const insideOf = (polygon: readonly number[]): [number, number] => {
    let u = polygon.reduce((sum, p) => sum + pointU[p]!, 0) / polygon.length;
    let v = polygon.reduce((sum, p) => sum + pointV[p]!, 0) / polygon.length;
    for (const [k, zero] of zeros.entries()) {
      const corner = polygon.find((p) => signAt(p, k) !== 0);
      if (corner === undefined) continue;
      const side = signAt(corner, k);
      for (let i = 0; i < 20 && zero(u, v) * side < 0; i++) {
        u = (u + pointU[corner]!) / 2;
        v = (v + pointV[corner]!) / 2;
      }
    }
    return [u, v];
  };
  /** A value that can be drawn: ±∞ only where heights cut it off. */
  const drawable = (v: number) =>
    heights || Number.isFinite(v) ? v : Number.NaN;

  /**
   * The value at `p` from inside a piece, which `[mu, mv]` is in: on a
   * boundary, the limit from there.
   */
  const valueFrom = (p: number, mu: number, mv: number): number => {
    const [u, v] = [pointU[p]!, pointV[p]!];
    const here = p < values.length ? values[p]! : f(u, v);
    if (!isBoundary(p)) return drawable(here);
    const toward = (t: number) => f(u + t * (mu - u), v + t * (mv - v));
    const limit = limitNear(toward, 0, 1) ?? toward(1e-2);
    if (!Number.isFinite(limit)) return limit;
    // The value itself, where that's what the limit is, without its noise.
    const close = 1e-4 * Math.abs(toward(1) - limit) + 1e-12 * Math.abs(limit);
    return Math.abs(here - limit) <= close ? here : limit;
  };

  /** How far apart the finite values among `corners` are, within the heights. */
  const spreadOf = (corners: readonly Corner[]) => {
    const finite = corners.map(({ v }) => v).filter(Number.isFinite);
    if (finite.length === 0) return 0;
    return Math.min(Math.max(...finite) - Math.min(...finite), high - low);
  };

  /**
   * The value neared at `corner` along the side to `other`. Pieces on either
   * side of a side that isn't on a boundary get the same one, so they meet.
   */
  const valueAlong = (corner: Corner, other: Corner): number => {
    if (alongBoundary(corner.p, other.p)) {
      // Values can't be followed along a boundary, but one that has run off by
      // the other end has done so all the way from here.
      const ranOff = Number.isFinite(corner.v) && !Number.isFinite(other.v);
      return ranOff ? other.v : corner.v;
    }
    const [u, v] = [pointU[corner.p]!, pointV[corner.p]!];
    const [du, dv] = [pointU[other.p]! - u, pointV[other.p]! - v];
    const limit = limitNear((t) => f(u + t * du, v + t * dv), 0, 1);
    return limit === undefined ? corner.v : drawable(limit);
  };

  // Where along a boundary the surface goes from +∞ to −∞, by its ends.
  const flips = new Map<number, number>();
  /**
   * The point between `a` and `b`, on a boundary, where the surface goes from
   * running off one way to the other, as (x − 1)/y does at x = 1.
   */
  const flipBetween = (a: Corner, b: Corner, mu: number, mv: number) => {
    const key = sideKey(a.p, b.p);
    const known = flips.get(key);
    if (known !== undefined) return known;
    // Just inside the piece, on its side of every boundary.
    const beside = (t: number): number => {
      const [u, v] = between(a.p, b.p, t);
      const inside = (by: number) =>
        [u + by * (mu - u), v + by * (mv - v)] as const;
      let by = 1e-3;
      const across = () => {
        const [iu, iv] = inside(by);
        return zeros.some((zero) => zero(iu, iv) * zero(mu, mv) < 0);
      };
      while (by < 0.5 && across()) by *= 2;
      return f(...inside(by));
    };
    const sign = Math.sign(a.v);
    const [t] = signChange((at) => sign * beside(at), 1e-9);
    const found = addPoint(a.p, b.p, t);
    flips.set(key, found);
    return found;
  };

  /**
   * The corners of a piece, with two at each point where the value it nears
   * depends on the direction it's neared from, as x/y does at the origin: one
   * for each side of the piece there. The surface is straight up and down
   * between them, and without that part would have a hole.
   */
  const fannedOut = (
    corners: readonly Corner[],
    mu: number,
    mv: number,
  ): readonly Corner[] => {
    if (!corners.some(({ p }) => isBoundary(p))) return corners;
    const spread = spreadOf(corners);
    return corners.flatMap((corner, i) => {
      const next = corners[(i + 1) % corners.length]!;
      const before = corners.at(i - 1)!;
      const fanned: Corner[] = [];
      if (isBoundary(corner.p) && before.p !== corner.p) {
        const [from, to] = [before, next].map((other) => ({
          p: corner.p,
          v: valueAlong(corner, other),
          toward: other.p,
        })) as [Corner, Corner];
        if (!alike(from.v, to.v, spread)) fanned.push(from, to);
        // Straight in from there can be across a boundary that bends away.
        else fanned.push(alike(corner.v, from.v, spread) ? corner : from);
      } else fanned.push(corner);
      const turnsOver =
        corner.v === -next.v &&
        !Number.isFinite(corner.v) &&
        alongBoundary(corner.p, next.p);
      if (turnsOver) {
        const p = flipBetween(corner, next, mu, mv);
        fanned.push(
          { p, v: corner.v, toward: corner.p },
          { p, v: next.v, toward: next.p },
        );
      }
      return fanned;
    });
  };

  // The mesh. A point has a vertex for each value the surface nears there.
  const positions: number[] = [];
  const normals: number[] = [];
  const triangles: number[] = [];
  const verticesAt = new Map<number, number[]>();
  const vertexOf = (
    { p, v }: Corner,
    spread: number,
    normal: () => readonly [number, number, number],
  ): number => {
    let own = verticesAt.get(p);
    if (!own) verticesAt.set(p, (own = []));
    // Along a crease, as |x| has at 0, each side has vertices of its own, to
    // be lit as it faces. Only a boundary can be one.
    const facing = own.length === 0 || isBoundary(p) ? normal() : undefined;
    const known = own.find(
      (i) =>
        alike(positions[3 * i + 2]!, v, spread) &&
        (!facing ||
          facing.reduce((sum, n, k) => sum + n * normals[3 * i + k]!, 0) >
            creased),
    );
    if (known !== undefined) return known;
    const added = positions.length / 3;
    positions.push(pointU[p]!, pointV[p]!, v);
    normals.push(...(facing ?? normal()));
    own.push(added);
    return added;
  };

  /** The slope of `f` at a place, from values `du` or `dv` to each side. */
  const slopeNear = (u: number, v: number, du: number, dv: number) => {
    const [before, here, after] = [
      f(u - du, v - dv),
      f(u, v),
      f(u + du, v + dv),
    ];
    const by = du + dv;
    const both = (after - before) / (2 * by);
    if (Number.isFinite(both)) return both;
    const ahead = (after - here) / by;
    return Number.isFinite(ahead) ? ahead : (here - before) / by;
  };
  /** The normal at a place, by values a little way around it. */
  const normalNear = (u: number, v: number, du: number, dv: number) =>
    unitNormal(slopeNear(u, v, du, 0), slopeNear(u, v, 0, dv));

  /** The normal at a grid point, from its neighbors on the grid. */
  const gridNormal = (i: number, j: number) => {
    const p = i * nv + j;
    const smooth = (q: number) => {
      if (!Number.isFinite(values[q]!)) return false;
      for (let k = 0; k < zeros.length; k++) {
        if (signAt(q, k) !== signAt(p, k)) return false;
      }
      return true;
    };
    const slope = (at: number, by: number, lines: readonly number[]) => {
      if (at === 0 || at + 1 === lines.length) return NaN;
      if (!smooth(p - by) || !smooth(p + by)) return NaN;
      const h0 = lines[at]! - lines[at - 1]!;
      const h1 = lines[at + 1]! - lines[at]!;
      const s0 = (values[p]! - values[p - by]!) / h0;
      const s1 = (values[p + by]! - values[p]!) / h1;
      return (h1 * s0 + h0 * s1) / (h0 + h1);
    };
    const [du, dv] = [slope(i, nv, us), slope(j, 1, vs)];
    if (!Number.isNaN(du + dv)) return unitNormal(du, dv);
    // On an edge of the range, or beside a boundary, from places nearby, so
    // surfaces sampled over ranges side by side are lit as one.
    const near = (lines: readonly number[], at: number) =>
      1e-3 * Math.abs(lines[at]! - (lines[at + 1] ?? lines[at - 1]!));
    return normalNear(us[i]!, vs[j]!, near(us, i), near(vs, j));
  };

  const sides = new Map<number, Side[]>();
  // The sides along boundaries of pieces with no values.
  const bare = new Map<number, readonly [number, number]>();

  /** Adds what's left of a piece once it's cut off at the heights. */
  const addPiece = (
    corners: readonly Corner[],
    spread: number,
    mu: number,
    mv: number,
  ) => {
    let kept = corners;
    for (const [name, limit, over] of [
      ["high", high, (v: number) => high - v],
      ["low", low, (v: number) => v - low],
    ] as const) {
      const within = (v: number) => over(v) >= 0;
      if (kept.every(({ v }) => within(v))) continue;
      kept = kept.flatMap((a, i) => {
        const b = kept[(i + 1) % kept.length]!;
        const own = within(a.v) ? [a] : [];
        if (within(a.v) === within(b.v)) return own;
        const [p, q] = within(a.v) ? [a, b] : [b, a];
        // Straight up and down, it's cut off at the same point.
        if (p.p === q.p) return [...own, { ...p, v: limit }];
        let point: number;
        if (alongBoundary(p.p, q.p)) {
          // Along a boundary the values are limits, so f can't be followed.
          const part = (limit - p.v) / (q.v - p.v);
          const t = Number.isFinite(p.v) && Number.isFinite(q.v) ? part : 0.5;
          point = addPoint(p.p, q.p, t);
        } else {
          point = crossing(cuts[name], p.p, q.p, (u, v) => over(f(u, v)));
        }
        return [...own, { p: point, v: limit }];
      });
    }
    if (kept.length < 3) return;
    const vertices = kept.map((corner) =>
      vertexOf(corner, spread, () => {
        const { p, toward } = corner;
        if (p < values.length && !isBoundary(p)) {
          return gridNormal(Math.floor(p / nv), p % nv);
        }
        // From just inside the piece, where there are values all around.
        const [u, v] = [pointU[p]!, pointV[p]!];
        let [toU, toV] = [mu - u, mv - v];
        if (toward !== undefined) {
          // Mostly toward the side it's a corner of.
          toU = 0.95 * (pointU[toward]! - u) + 0.05 * toU;
          toV = 0.95 * (pointV[toward]! - v) + 0.05 * toV;
        }
        // Further in if that's across a boundary that bends into the piece.
        let part = 1e-3;
        while (
          part < 1 &&
          !Number.isFinite(f(u + part * toU, v + part * toV))
        ) {
          part = Math.min(4 * part, 1);
        }
        const h = 0.1 * part * Math.hypot(toU, toV);
        return normalNear(u + part * toU, v + part * toV, h, h);
      }),
    );
    for (let i = 1; i + 1 < vertices.length; i++) {
      const [a, b, c] = [vertices[0]!, vertices[i]!, vertices[i + 1]!];
      if (a !== b && b !== c && a !== c) triangles.push(a, b, c);
    }
  };

  /** Cuts a triangle along the boundaries, and adds each piece with values. */
  const addTriangle = (triangle: readonly number[]) => {
    let pieces: (readonly number[])[] = [triangle];
    for (let k = 0; k < zeros.length; k++) {
      pieces = pieces.flatMap((piece) => {
        const has = (sign: number) => piece.some((p) => signAt(p, k) === sign);
        return has(1) && has(-1)
          ? [onSide(piece, k, 1), onSide(piece, k, -1)]
          : [piece];
      });
    }
    for (const piece of pieces) {
      if (piece.length < 3) continue;
      const [mu, mv] = insideOf(piece);
      if (!inDomain(mu, mv)) {
        for (const [i, p] of piece.entries()) {
          const q = piece[(i + 1) % piece.length]!;
          if (p !== q && alongBoundary(p, q)) bare.set(sideKey(p, q), [p, q]);
        }
        continue;
      }
      let corners: readonly Corner[] = piece.map((p) => ({
        p,
        v: valueFrom(p, mu, mv),
      }));
      if (corners.some(({ v }) => Number.isNaN(v))) {
        // It stops somewhere no restriction says: follow it to there.
        const hasValue = (u: number, v: number) =>
          Number.isNaN(drawable(f(u, v))) ? -1 : 1;
        corners = corners.flatMap((a, i) => {
          const b = corners[(i + 1) % corners.length]!;
          const [here, next] = [!Number.isNaN(a.v), !Number.isNaN(b.v)];
          const own = here ? [a] : [];
          if (here === next) return own;
          const [p, q] = here ? [a.p, b.p] : [b.p, a.p];
          const point = crossing(cuts.edge, p, q, hasValue, edge);
          const v = drawable(f(pointU[point]!, pointV[point]!));
          return Number.isNaN(v) ? own : [...own, { p: point, v }];
        });
        if (corners.length < 3) continue;
      }
      corners = fannedOut(corners, mu, mv);
      const spread = spreadOf(corners);
      for (const [i, a] of corners.entries()) {
        const b = corners[(i + 1) % corners.length]!;
        if (a.p === b.p || !alongBoundary(a.p, b.p)) continue;
        const [p, q] = a.p < b.p ? [a, b] : [b, a];
        const key = sideKey(p.p, q.p);
        const found = sides.get(key) ?? [];
        sides.set(key, [...found, { ends: [p, q], spread }]);
      }
      addPiece(corners, spread, mu, mv);
    }
  };

  // Most cells are nowhere near a boundary, and are just two triangles.
  const regular = new Uint8Array(values.length);
  for (let p = 0; p < values.length; p++) {
    regular[p] =
      Number.isFinite(values[p]!) &&
      !isBoundary(p) &&
      inDomain(pointU[p]!, pointV[p]!)
        ? 1
        : 0;
  }
  const hasNone = (p: number) => Number.isNaN(values[p]!) && isBoundary(p);
  const alikeSigns = (cell: readonly number[]) => {
    for (let k = 0; k < zeros.length; k++) {
      const sign = signAt(cell[0]!, k);
      if (cell.some((p) => signAt(p, k) !== sign)) return false;
    }
    return true;
  };
  for (let i = 0; i + 1 < nu; i++) {
    for (let j = 0; j + 1 < nv; j++) {
      const a = i * nv + j;
      if (leavesOut?.(a)) continue;
      const [b, c, d] = [a + nv, a + nv + 1, a + 1];
      const cell = [a, b, c, d];
      if (cell.every((p) => regular[p]) && alikeSigns(cell)) {
        if (cell.every((p) => values[p]! > high)) continue;
        if (cell.every((p) => values[p]! < low)) continue;
        if (cell.every((p) => values[p]! >= low && values[p]! <= high)) {
          const [va, vb, vc, vd] = cell.map((p) =>
            vertexOf({ p, v: values[p]! }, 0, () =>
              gridNormal(Math.floor(p / nv), p % nv),
            ),
          ) as [number, number, number, number];
          triangles.push(va, vb, vd, vb, vc, vd);
          continue;
        }
      }
      // From a corner with no value, both ways across it and the diagonal
      // between them are followed, to miss less of what's neared there.
      const turned = [a, c].some(hasNone) && ![b, d].some(hasNone);
      if (turned) {
        addTriangle([a, b, c]);
        addTriangle([a, c, d]);
      } else {
        addTriangle([a, b, d]);
        addTriangle([b, c, d]);
      }
    }
  }

  // What happens along each boundary, by the values on its two sides.
  const rims: Side[] = [];
  const breaks: Side[] = [];
  const onBorder = (p: number, q: number) =>
    [
      [pointU, us],
      [pointV, vs],
    ].some(([at, lines]) =>
      [lines![0]!, lines!.at(-1)!].some((t) => at![p] === t && at![q] === t),
    );
  for (const found of sides.values()) {
    const [one, other] = found as [Side, Side?];
    const [p, q] = one.ends;
    if (onBorder(p.p, q.p)) continue;
    const ends = found.flatMap((side) => side.ends);
    const runsOff = ends.some(({ v }) => !Number.isFinite(v));
    const spread = Math.max(...found.map((side) => side.spread));
    const joined =
      other !== undefined &&
      alike(p.v, other.ends[0].v, spread) &&
      alike(q.v, other.ends[1].v, spread);
    if (joined && !runsOff) continue;
    if (other || runsOff) {
      const flat = [
        { ...p, v: 0 },
        { ...q, v: 0 },
      ] as const;
      breaks.push({ ends: flat, spread: 0 });
    }
    for (const side of found) {
      if (side.ends.some(({ v }) => !Number.isFinite(v))) continue;
      rims.push(side);
    }
  }
  const pointOf = ({ p, v }: Corner): SurfacePoint => ({
    at: [pointU[p]!, pointV[p]!],
    v,
  });

  // What there is of the surface with none of it around: lines along
  // boundaries, and points where a boundary's expression only touches 0.
  const lone: Side[] = [];
  /** About how far apart the grid's lines are at a place. */
  const cellAt = (lines: readonly number[], t: number) => {
    const next = lines.findIndex((line) => line > t);
    const i = next === -1 ? lines.length - 1 : Math.max(next, 1);
    return lines[i]! - lines[i - 1]!;
  };
  const loneValue = (u: number, v: number) =>
    drawable(touches(u, v, cellAt(us, u), cellAt(vs, v)));
  /**
   * The place on the boundary beside the middle of a side along it, which only
   * follows it roughly where it bends, or nothing if it isn't near there.
   */
  const middleOf = (p: number, q: number) => {
    const [u, v] = between(p, q, 0.5);
    const [du, dv] = [pointU[q]! - pointU[p]!, pointV[q]! - pointV[p]!];
    const across = (t: number) => [u - t * dv, v + t * du] as const;
    for (const [k, zero] of zeros.entries()) {
      if (signAt(p, k) !== 0 || signAt(q, k) !== 0) continue;
      if (isRounding(zero, u, v, du || dv, dv || du)) return across(0);
      const [one, other] = [-0.25, 0.25].map((t) => zero(...across(t)));
      if (!(one! * other! < 0)) continue;
      const [near] = signChange(
        (t) => Math.sign(one!) * zero(...across(t / 2 - 0.25)),
        1e-16,
      );
      return across(near / 2 - 0.25);
    }
  };
  for (const [key, [p, q]] of bare) {
    if (sides.has(key)) continue;
    const middle = middleOf(p, q);
    if (!middle || Number.isNaN(loneValue(...middle))) continue;
    // There can be surface beside it that no piece has: past the edge of the
    // ranges, or between the side and a boundary that bends away from it.
    const [du, dv] = [pointU[q]! - pointU[p]!, pointV[q]! - pointV[p]!];
    // By the size of a cell, since a side can be too short to tell from rounding.
    const cell = Math.min(cellAt(us, middle[0]), cellAt(vs, middle[1]));
    const besideIt = [1e-3, -1e-3].some((part) => {
      const by = (part * cell) / Math.hypot(du, dv);
      return inDomain(middle[0] - by * dv, middle[1] + by * du);
    });
    if (besideIt) continue;
    const ends = [p, q].map((end) => ({
      p: end,
      v: loneValue(pointU[end]!, pointV[end]!),
    })) as [Corner, Corner];
    if (!ends.every(({ v }) => Number.isFinite(v))) continue;
    lone.push({ ends, spread: Math.abs(ends[0].v - ends[1].v) });
  }

  const points: SurfacePoint[] = [];
  for (const [k, each] of zeroValues.entries()) {
    const zero = zeros[k]!;
    for (let p = 0; p < values.length; p++) {
      const size = Math.abs(each[p]!);
      const [i, j] = [Math.floor(p / nv), p % nv];
      // Only a place nearer 0 than all those around it is worth a look.
      let least = true;
      for (const [di, dj] of directions) {
        const [ni, nj] = [i + di, j + dj];
        if (ni < 0 || nj < 0 || ni >= nu || nj >= nv) continue;
        const beside = each[ni * nv + nj]!;
        if (!(size <= Math.abs(beside)) || each[p]! * beside < 0) {
          least = false;
          break;
        }
      }
      if (!least) continue;
      const [du, dv] = [cellAt(us, us[i]!), cellAt(vs, vs[j]!)];
      let at: readonly [number, number] | undefined = [us[i]!, vs[j]!];
      if (size !== 0) at = nearestToZero(zero, at, du, dv);
      if (!at) continue;
      const [u, v] = at;
      const isOutside = [[u, us, du] as const, [v, vs, dv] as const].some(
        ([t, lines, cell]) =>
          t < lines[0]! - 1e-9 * cell || t > lines.at(-1)! + 1e-9 * cell,
      );
      if (isOutside) continue;
      const known = points.some(
        ({ at: [a, b] }) =>
          Math.abs(a - u) < 1e-6 * du && Math.abs(b - v) < 1e-6 * dv,
      );
      if (known) continue;
      // It stands alone if it's not 0, and there's no surface, all around.
      const ring = directions.map(
        ([a, b]) => [u + 0.1 * a * du, v + 0.1 * b * dv] as const,
      );
      // With both signs, it's on a line instead.
      const beside = ring.map((place) => zero(...place));
      if (new Set(beside.map(Math.sign)).size > 1) continue;
      const sizes = beside.map(Math.abs);
      if (!(Math.min(...sizes) > 1e-9 * Math.max(...sizes))) continue;
      if (ring.some((place) => inDomain(...place))) continue;
      const value = drawable(touches(u, v, du, dv));
      if (value >= low && value <= high) points.push({ at: [u, v], v: value });
    }
  }

  return {
    positions: Float64Array.from(positions),
    normals: Float32Array.from(normals),
    triangles: Uint32Array.from(triangles),
    rims: linesOf(rims).flatMap((line) =>
      withinHeights(line.map(pointOf), low, high),
    ),
    breaks: linesOf(breaks).map((line) => line.map((c) => pointOf(c).at)),
    points,
    lines: linesOf(lone).flatMap((line) =>
      withinHeights(line.map(pointOf), low, high),
    ),
  };
}

/**
 * The sign of `n`, with 0 for what's only rounding next to `around`. ±∞, as
 * `x − ∞` is, isn't 0 however large what's around it.
 */
const signOf = (n: number, around: number) =>
  Number.isFinite(n) && Math.abs(n) <= 1e-12 * around
    ? 0
    : Math.sign(n) || (n === 0 ? 0 : 1);

/** Whether two values are one, on a piece whose values are `spread` apart. */
const alike = (a: number, b: number, spread: number) =>
  a === b ||
  (Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.abs(a - b) <=
      1e-3 * spread + 1e-12 * Math.max(Math.abs(a), Math.abs(b)));

/** The cosine of the angle normals differ by on the two sides of a crease. */
const creased = 0.9;

/** The unit normal of a surface with these slopes, pointing up. */
function unitNormal(du: number, dv: number): [number, number, number] {
  // Too steep to have a slope is straight up and down.
  const [a, b] = [du, dv].map((d) =>
    Number.isNaN(d) ? 0 : Math.min(Math.max(d, -1e12), 1e12),
  ) as [number, number];
  const length = Math.hypot(a, b, 1);
  return [-a / length, -b / length, 1 / length];
}

/** Joins segments end to end into lines, each as long as it can be. */
function linesOf(segments: readonly Side[]): Corner[][] {
  const at = new Map<number, number[]>();
  for (const [s, { ends }] of segments.entries()) {
    for (const { p } of ends) at.set(p, [...(at.get(p) ?? []), s]);
  }
  const used = new Set<number>();
  /** The rest of the line on from `end`. */
  const onFrom = (end: Corner): Corner[] => {
    const line: Corner[] = [];
    for (;;) {
      let nearest: { s: number; next: Corner; away: number } | undefined;
      for (const s of at.get(end.p) ?? []) {
        if (used.has(s)) continue;
        const { ends, spread } = segments[s]!;
        const [a, b] = ends;
        const [here, next] = a.p === end.p ? [a, b] : [b, a];
        // Both sides of a jump start here: follow the one it's on.
        if (!alike(here.v, end.v, spread)) continue;
        const away = Math.abs(here.v - end.v);
        if (!nearest || away < nearest.away) nearest = { s, next, away };
      }
      if (!nearest) return line;
      used.add(nearest.s);
      line.push(nearest.next);
      end = nearest.next;
    }
  };
  const lines: Corner[][] = [];
  for (const [s, { ends }] of segments.entries()) {
    if (used.has(s)) continue;
    used.add(s);
    const [a, b] = ends;
    const after = onFrom(b);
    lines.push([...onFrom(a).reverse(), a, b, ...after]);
  }
  return lines;
}

/** The parts of a line on the surface from `low` to `high`. */
function withinHeights(
  line: readonly SurfacePoint[],
  low: number,
  high: number,
): SurfacePoint[][] {
  const within = ({ v }: SurfacePoint) => v >= low && v <= high;
  if (line.every(within)) return [[...line]];
  const parts: SurfacePoint[][] = [];
  let part: SurfacePoint[] = [];
  const finish = () => {
    if (part.length > 1) parts.push(part);
    part = [];
  };
  for (const [i, b] of line.entries()) {
    const a = line[i - 1];
    if (a && a.v !== b.v) {
      // Where it passes each limit on the way here, in order.
      const passed = [low, high]
        .map((limit) => (limit - a.v) / (b.v - a.v))
        .filter((t) => t > 0 && t < 1)
        .sort((s, t) => s - t);
      for (const t of passed) {
        const at = (k: 0 | 1) => a.at[k] + t * (b.at[k] - a.at[k]);
        part.push({ at: [at(0), at(1)], v: a.v + t * (b.v - a.v) });
        if (part.length > 1) finish();
      }
    }
    if (within(b)) part.push(b);
    else finish();
  }
  finish();
  return parts;
}
