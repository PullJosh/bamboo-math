import {
  eq,
  keyOf,
  type Condition,
  type Node,
  type Relation,
} from "@math-libraries/structs";
import { compileFloat, evaluateFloat } from "./float.js";
import { compileHolds } from "./holds.js";
import { findLimit } from "./limit.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";
import { elementsBetween, solveSet, type SetElement } from "./solveSet.js";

// Where a curve y = f(x) starts, stops or breaks, and sampling it for a
// graph. The places come from solving the boundaries of the expression's
// restrictions exactly; what happens at each is read from the values just
// beside it. What can't be solved is found by sampling, more roughly.

/**
 * The value an expression approaches from one side of a point: a number,
 * ±Infinity, or undefined when it has no value on that side.
 */
export type Limit = number | undefined;

/**
 * A place where a curve isn't simply continuous, at a boundary of one of
 * its restrictions:
 *
 * - `hole`: no value, but the same finite limit from both sides, as in
 *   x²/x at 0.
 * - `pole`: running off to ±∞ from at least one side, as in 1/x at 0.
 * - `jump`: different finite limits from each side, as in |x|/x at 0.
 * - `edge`: a value on one side only, as in √x at 0. The edge is closed
 *   when there's a value at the point itself.
 * - `isolated`: a value at the point and on neither side.
 */
export interface SpecialPoint {
  readonly kind: "hole" | "pole" | "jump" | "edge" | "isolated";
  /** Where it is, in floating point. */
  readonly at: number;
  /** Where it is, exactly, as solved. */
  readonly exact: Node;
  /** The value at the point itself, if there is one. */
  readonly value: number | undefined;
  /** The limit from below. */
  readonly left: Limit;
  /** The limit from above. */
  readonly right: Limit;
}

/** Whether two finite limits are the same, allowing for rounding. */
const same = (a: number, b: number) =>
  Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * The limit of `f` at `at` from one side (`direction` 1 from above, −1 from
 * below), read from its values 10⁻⁴, 10⁻⁶ and 10⁻⁸ away. Values that keep
 * moving away from 0 at least as fast as a logarithm's are taken to be
 * infinite. Otherwise the three values are extrapolated to the point with
 * Aitken's Δ², which is exact for x²/x and for √x at 0.
 */
function limitOf(f: (t: number) => number, at: number, direction: 1 | -1) {
  const scale = Math.max(1, Math.abs(at));
  const [far, middle, near] = [1e-4, 1e-6, 1e-8].map((h) =>
    f(at + direction * h * scale),
  ) as [number, number, number];
  return extrapolated(far, middle, near);
}

/**
 * The value three samples approach, taken ever closer to a point at
 * geometric steps: undefined if the nearest has none, ±Infinity if they
 * keep moving away from 0 at least as fast as a logarithm, and otherwise
 * their extrapolation by Aitken's Δ².
 */
export function extrapolated(
  far: number,
  middle: number,
  near: number,
): number | undefined {
  if (Number.isNaN(near)) return undefined;
  if (!Number.isFinite(near)) return near;
  if (Number.isNaN(far) || Number.isNaN(middle)) return near;
  const [outer, inner] = [middle - far, near - middle];
  if (Math.abs(inner) <= 1e-12 * Math.max(1, Math.abs(near))) return near;
  const growing =
    Math.abs(inner) >= 0.5 * Math.abs(outer) &&
    Math.sign(inner) === Math.sign(outer) &&
    Math.sign(inner) === Math.sign(near);
  if (growing) return Math.sign(near) * Infinity;
  return near - (inner * inner) / (inner - outer);
}

/**
 * What happens to `f` at a boundary point `at`, or nothing if it's
 * continuous there. Whether there's a value at the point comes from its
 * restrictions, not from `f`, since rounding can put a float just across a
 * boundary: `sin π` is 1.2 × 10⁻¹⁶ in floating point, which would give
 * sin x / sin x a value at π. An `included` point (the boundary of a `≤` or
 * `≥`) takes its value from the side with one.
 */
function classify(
  f: (t: number) => number,
  at: number,
  exact: Node,
  included: boolean,
): SpecialPoint | undefined {
  const left = limitOf(f, at, -1);
  const right = limitOf(f, at, 1);
  const here = f(at);
  const finite = (n: number | undefined) =>
    n !== undefined && Number.isFinite(n) ? n : undefined;
  const side =
    left === undefined
      ? finite(right)
      : right === undefined
        ? finite(left)
        : undefined;
  // The side's limit, or the value at the point when they agree, since an
  // extrapolated limit carries a little noise: √x at 0 is exactly 0.
  const value = !included
    ? undefined
    : side === undefined
      ? finite(here)
      : finite(here) !== undefined && same(here, side)
        ? here
        : side;
  const point = { at, exact, value, left, right };
  const infinite = [left, right].some(
    (l) => l !== undefined && !Number.isFinite(l),
  );
  if (left === undefined && right === undefined) {
    return value === undefined ? undefined : { kind: "isolated", ...point };
  }
  if (infinite) return { kind: "pole", ...point };
  if (left === undefined || right === undefined) {
    return { kind: "edge", ...point };
  }
  if (!same(left, right)) return { kind: "jump", ...point };
  if (value !== undefined && same(left, value)) return undefined;
  return { kind: value === undefined ? "hole" : "jump", ...point };
}

/** A restriction with the solutions of each of its boundaries, if solved. */
interface Boundary {
  readonly restriction: Condition;
  /**
   * The solutions of each link as an equation, and whether they're in the
   * domain: true for `≤` and `≥`, false for `≠`, `<` and `>`.
   */
  readonly sets:
    readonly { readonly set: Node; readonly included: boolean }[] | undefined;
}

/**
 * The boundaries of `node`'s restrictions, and of `where`, each solved with
 * `solveSet`.
 */
function boundariesOf(
  node: Node,
  scope: Scope,
  variable: string,
  where: readonly Condition[] = [],
): Boundary[] {
  return [...restrictions(node, scope, variable), ...where].map(
    (restriction) => {
      const sets: { set: Node; included: boolean }[] = [];
      for (const { operands, operators } of relationsIn(restriction)) {
        for (let i = 0; i + 1 < operands.length; i++) {
          const solving = solveSet(
            eq(operands[i]!, operands[i + 1]!),
            variable,
          );
          if (solving.problem) return { restriction, sets: undefined };
          const included = operators[i] === "le" || operators[i] === "ge";
          sets.push({ set: solving.set, included });
        }
      }
      return { restriction, sets };
    },
  );
}

/**
 * Every relation in a condition, whose boundaries are the condition's:
 * `x < −1 ∨ x > 1` can only change at −1 and 1.
 */
function relationsIn(condition: Node): Relation[] {
  if (condition.kind === "relation") return [condition];
  if (condition.kind === "system") return [...condition.relations];
  if (condition.kind !== "apply") return [];
  return condition.args.flatMap(relationsIn);
}

/** The special points among `boundaries`' solutions from `from` to `to`. */
function pointsBetween(
  f: (t: number) => number,
  boundaries: readonly Boundary[],
  scope: Scope,
  from: number,
  to: number,
  refine?: (p: SpecialPoint) => SpecialPoint,
): { points: SpecialPoint[]; unsolved: Condition[] } {
  const found: (SetElement & { included: boolean })[] = [];
  const unsolved: Condition[] = [];
  for (const { restriction, sets } of boundaries) {
    const elements = sets?.map(({ set, included }) =>
      elementsBetween(set, scope, from, to)?.map((e) => ({ ...e, included })),
    );
    if (!elements || elements.some((e) => e === undefined)) {
      unsolved.push(restriction);
      continue;
    }
    for (const each of elements) found.push(...each!);
  }
  // One point from several boundaries is in the domain only if every one
  // of them includes it.
  const merged: (SetElement & { included: boolean })[] = [];
  for (const p of found.sort((a, b) => a.at - b.at)) {
    const last = merged.at(-1);
    if (last && same(last.at, p.at)) {
      merged[merged.length - 1] = {
        ...last,
        included: last.included && p.included,
      };
    } else merged.push(p);
  }
  const points = merged
    .map(({ at, exact, included }) => classify(f, at, exact, included))
    .filter((p): p is SpecialPoint => p !== undefined);
  // Exact limits are worth finding for a few points, not for every pole of
  // tan x zoomed far out.
  const refined =
    refine && points.length <= maxRefined ? points.map(refine) : points;
  return { points: refined, unsolved };
}

/** How many special points in a range have their limits found exactly. */
const maxRefined = 64;

/**
 * A refiner for `node`'s special points: each finite limit beside a hole,
 * jump or edge found exactly by `findLimit`, where it can be, in place of
 * the estimate from values nearby. Remembers what it finds, so a graph
 * refining the same points frame after frame finds each once.
 */
function refinerFor(
  node: Node,
  scope: Scope,
  variable: string,
): (p: SpecialPoint) => SpecialPoint {
  const known = new Map<string, number | undefined>();
  const exactly = (point: Node, side: "left" | "right") => {
    const key = `${side} ${keyOf(point)}`;
    if (!known.has(key)) {
      const found = findLimit(node, variable, point, { side, scope });
      const value =
        found.value && found.value.kind !== "approximate"
          ? evaluateFloat(found.value, scope)
          : undefined;
      known.set(key, Number.isFinite(value) ? value : undefined);
    }
    return known.get(key);
  };
  return (p) => {
    if (p.kind === "pole" || p.kind === "isolated") return p;
    const sharpen = (limit: Limit, side: "left" | "right") =>
      limit === undefined || !Number.isFinite(limit)
        ? limit
        : (exactly(p.exact, side) ?? limit);
    return {
      ...p,
      left: sharpen(p.left, "left"),
      right: sharpen(p.right, "right"),
    };
  };
}

/**
 * Where a curve of `node` in `variable` starts, stops or breaks between
 * `from` and `to`, in order: each solution of a boundary of its
 * `restrictions` (solved with `solveSet`, so `tan x` has a pole at every
 * π/2 + kπ), sorted by what happens there. A restriction whose boundary
 * can't be solved, or has too many solutions in the range to list (see
 * `elementsBetween`), is given back as `unsolved`.
 */
export function specialPoints(
  node: Node,
  scope: Scope,
  variable: string,
  from: number,
  to: number,
): { points: SpecialPoint[]; unsolved: Condition[] } {
  const f = compileFloat(node, scope, variable);
  const boundaries = boundariesOf(node, scope, variable);
  const refine = refinerFor(node, scope, variable);
  return pointsBetween(f, boundaries, scope, from, to, refine);
}

/**
 * A point on a curve: `v` is its value at `t`. At the end of a piece next
 * to a pole, `v` is ±Infinity, the way the curve runs off.
 */
export interface CurvePoint {
  readonly t: number;
  readonly v: number;
}

/** Options for `compileCurve`. */
export interface CurveOptions {
  /**
   * Restrictions the curve has besides its own, such as `x < 0` for a
   * curve that's only drawn left of 0. It has no value where they don't
   * hold, and their boundaries are found like its own.
   */
  readonly where?: readonly Condition[];
}

/** A curve sampled for drawing, from `compileCurve`. */
export interface CurveSample {
  /** Unbroken pieces of the curve, each a polyline to draw. */
  readonly pieces: readonly (readonly CurvePoint[])[];
  /** Points missing from the curve, drawn as open circles. */
  readonly holes: readonly CurvePoint[];
  /** Points that are ends of the curve or apart from it, drawn as dots. */
  readonly dots: readonly CurvePoint[];
  /** Where the curve has a vertical asymptote. */
  readonly asymptotes: readonly number[];
}

/** How far a value must grow, past its neighbours, to count as a pole. */
const poleGrowth = 1e6;

/**
 * Compiles a curve of `node` in `variable` for sampling, as a graph does:
 * `compileCurve(node, scope, "x")(from, to, step)` samples it at every
 * multiple of `step` between `from` and `to`, and at each end.
 *
 * The curve is cut at its `specialPoints` in the range. Its restrictions'
 * boundaries are solved once, when compiling, and their solutions listed
 * for each range. Each piece ends exactly at a hole, edge, jump or pole, at
 * its limit there, so √x starts at (0, 0) however it's sampled, 1/x runs to
 * ±∞ on each side of 0, and sin x / sin x has a hole at every kπ. Holes,
 * ends and lone points are marked, and poles give asymptotes.
 *
 * Where a boundary can't be solved, or has too many solutions in the range
 * to list, the samples are searched instead: a curve that stops between
 * two samples is followed to where it stops by bisection, and two samples
 * that change sign, or that sit beside a peak, are searched for a pole
 * between them. This finds the poles of `tan(x³)` and `1/sin²(x³)`, but
 * not a hole, or a pole that grows as slowly as a logarithm's.
 *
 * With `where`, the curve is drawn only where those restrictions hold too.
 */
export function compileCurve(
  node: Node,
  scope: Scope,
  variable: string,
  { where = [] }: CurveOptions = {},
): (from: number, to: number, step: number) => CurveSample {
  const f = restricted(compileFloat(node, scope, variable), where, scope, [
    variable,
  ]);
  const boundaries = boundariesOf(node, scope, variable, where);
  const refine = refinerFor(node, scope, variable);
  const value = (t: number) => {
    const v = f(t);
    return Number.isFinite(v) ? v : NaN;
  };

  /** The last point with a value, going from `t` (with one) toward `u`. */
  const lastDefined = (t: number, u: number): CurvePoint => {
    let [defined, undefined_] = [t, u];
    for (let i = 0; i < 64; i++) {
      const middle = (defined + undefined_) / 2;
      if (middle === defined || middle === undefined_) break;
      if (Number.isNaN(value(middle))) undefined_ = middle;
      else defined = middle;
    }
    return { t: defined, v: value(defined) };
  };

  /** A pole between two samples of opposite sign, by bisection. */
  const poleAcross = (a: CurvePoint, b: CurvePoint): number | undefined => {
    const start = Math.max(1, Math.abs(a.v), Math.abs(b.v));
    let [lo, hi] = [a, b];
    for (let i = 0; i < 64; i++) {
      const t = (lo.t + hi.t) / 2;
      if (t === lo.t || t === hi.t) break;
      const v = value(t);
      if (Number.isNaN(v)) return undefined;
      if (Math.sign(v) === Math.sign(lo.v)) lo = { t, v };
      else hi = { t, v };
    }
    const reached = Math.min(Math.abs(lo.v), Math.abs(hi.v));
    return reached > poleGrowth * start ? (lo.t + hi.t) / 2 : undefined;
  };

  /** A pole between two samples of the same sign, by ternary search. */
  const poleWithin = (a: CurvePoint, b: CurvePoint): number | undefined => {
    const start = Math.max(1, Math.abs(a.v), Math.abs(b.v));
    let [lo, hi] = [a.t, b.t];
    for (let i = 0; i < 100; i++) {
      const [p, q] = [lo + (hi - lo) / 3, hi - (hi - lo) / 3];
      if (p === lo || q === hi) break;
      const [vp, vq] = [Math.abs(f(p)), Math.abs(f(q))];
      if (Number.isNaN(vp) || Number.isNaN(vq)) return undefined;
      if (vp < vq) lo = p;
      else hi = q;
    }
    const t = (lo + hi) / 2;
    const reached = Math.abs(f(t));
    // ±∞ or NaN at the very middle (as for 1/0) is a pole too.
    const pole = !(reached <= poleGrowth * start);
    return pole && t > a.t && t < b.t ? t : undefined;
  };

  return (from, to, step) => {
    const pieces: CurvePoint[][] = [];
    const holes: CurvePoint[] = [];
    const dots: CurvePoint[] = [];
    const asymptotes: number[] = [];
    const asymptote = (t: number) => {
      if (!asymptotes.some((u) => Math.abs(u - t) <= step * 1e-6)) {
        asymptotes.push(t);
      }
    };

    const inside = pointsBetween(
      f,
      boundaries,
      scope,
      from,
      to,
      refine,
    ).points.filter((p) => p.at > from && p.at < to);
    for (const p of inside) {
      if (p.kind === "pole") asymptotes.push(p.at);
      if (p.value !== undefined) dots.push({ t: p.at, v: p.value });
      if (p.kind === "hole") {
        holes.push({ t: p.at, v: (p.left! + p.right!) / 2 });
        continue;
      }
      // Each side that ends at a finite value the point doesn't have ends
      // in a hole, beside a pole too: 2^(1/x) runs into (0, 0) from the left.
      for (const limit of [p.left, p.right]) {
        if (limit === undefined || !Number.isFinite(limit)) continue;
        if (p.value !== undefined && same(limit, p.value)) continue;
        holes.push({ t: p.at, v: limit });
      }
    }

    /**
     * Where a piece ends at a special point: its limit from that side, or
     * the value at the point when they agree, which is exact where the
     * limit, extrapolated, carries a little noise.
     */
    const endAt = (p: SpecialPoint, limit: Limit): Limit =>
      limit !== undefined && p.value !== undefined && same(limit, p.value)
        ? p.value
        : limit;

    // Each stretch between special points is sampled on its own, starting
    // and ending at its limits there.
    const ends = [from, ...inside.map((p) => p.at), to];
    for (let s = 0; s + 1 < ends.length; s++) {
      const [lo, hi] = [ends[s]!, ends[s + 1]!];
      const startLimit =
        s === 0 ? value(lo) : endAt(inside[s - 1]!, inside[s - 1]!.right);
      const endLimit =
        s + 1 === ends.length - 1
          ? value(hi)
          : endAt(inside[s]!, inside[s]!.left);
      let inner: CurvePoint[] = [];
      for (let k = Math.floor(lo / step) + 1; k * step < hi; k++) {
        inner.push({ t: k * step, v: f(k * step) });
      }
      // Beside a pole the values can overflow before they reach it, as
      // 2^(1/x) does for x under 1/1024: those samples are the curve still
      // climbing toward the pole, not a gap in it.
      const overflowing = (limit: Limit) => (p: CurvePoint) =>
        limit !== undefined && !Number.isFinite(limit) && p.v === limit;
      const fromStart = inner.findIndex((p) => !overflowing(startLimit)(p));
      inner = inner.slice(fromStart === -1 ? inner.length : fromStart);
      while (inner.length > 0 && overflowing(endLimit)(inner.at(-1)!)) {
        inner.pop();
      }
      const samples: CurvePoint[] = [
        { t: lo, v: startLimit ?? NaN },
        ...inner.map(({ t, v }) => ({ t, v: Number.isFinite(v) ? v : NaN })),
        { t: hi, v: endLimit ?? NaN },
      ];
      sampleStretch(samples);
    }

    function sampleStretch(samples: readonly CurvePoint[]) {
      let piece: CurvePoint[] = [];
      const finish = () => {
        if (piece.length > 0) pieces.push(piece);
        piece = [];
      };
      /** Ends the piece at a pole at `t`, and starts the next one there. */
      const breakAt = (t: number, before: number, after: number) => {
        piece.push({ t, v: Math.sign(before) * Infinity });
        finish();
        asymptote(t);
        piece.push({ t, v: Math.sign(after) * Infinity });
      };
      /** Whether `v` is far past `near`, as a curve is close to a pole. */
      const huge = (v: number, near: number) =>
        Math.abs(v) > poleGrowth * Math.max(1, Math.abs(near));
      const magnitude = (i: number) => Math.abs(samples[i]?.v ?? NaN);
      /**
       * Whether samples i − 1 and i are at the top of a peak in size,
       * together or either one alone, where a pole may be between them.
       */
      const peak = (i: number) =>
        (magnitude(i - 1) > magnitude(i - 2) &&
          magnitude(i) > magnitude(i + 1)) ||
        (magnitude(i - 1) > magnitude(i - 2) &&
          magnitude(i - 1) > magnitude(i)) ||
        (magnitude(i) > magnitude(i - 1) && magnitude(i) > magnitude(i + 1));

      for (let i = 0; i < samples.length; i++) {
        const here = samples[i]!;
        const before = samples[i - 1];
        const defined = !Number.isNaN(here.v);
        const wasDefined = before !== undefined && !Number.isNaN(before.v);
        if (!defined) {
          // Follow the curve to where it stops, which may be a pole.
          if (wasDefined && Number.isFinite(before.v)) {
            const last = lastDefined(before.t, here.t);
            if (huge(last.v, before.v)) {
              piece.push({ t: last.t, v: Math.sign(last.v) * Infinity });
              asymptote(last.t);
            } else piece.push(last);
          }
          finish();
          continue;
        }
        if (before && !wasDefined && Number.isFinite(here.v)) {
          const first = lastDefined(here.t, before.t);
          if (huge(first.v, here.v)) {
            piece.push({ t: first.t, v: Math.sign(first.v) * Infinity });
            asymptote(first.t);
          } else piece.push(first);
        } else if (
          wasDefined &&
          Number.isFinite(before.v) &&
          Number.isFinite(here.v)
        ) {
          const pole =
            Math.sign(before.v) * Math.sign(here.v) < 0
              ? poleAcross(before, here)
              : peak(i)
                ? poleWithin(before, here)
                : undefined;
          if (pole !== undefined) breakAt(pole, before.v, here.v);
        }
        piece.push(here);
      }
      finish();
    }

    return { pieces, holes, dots, asymptotes };
  };
}

/** `f`, with no value (NaN) where any of `where` doesn't hold. */
function restricted(
  f: (t: number) => number,
  where: readonly Condition[],
  scope: Scope,
  variables: readonly string[],
): (t: number) => number {
  if (where.length === 0) return f;
  const tests = where.map((r) => compileHolds(r, scope, variables));
  return (t) => (tests.every((test) => test(t) === true) ? f(t) : NaN);
}
