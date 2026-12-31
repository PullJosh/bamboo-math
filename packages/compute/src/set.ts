import {
  and,
  constants,
  eq,
  mapNodes,
  ne,
  not,
  rational,
  subtract,
  symbolKey,
  type Condition,
  type Node,
  type Relation,
} from "@bamboo-math/structs";
import { boundarySets, compileCurve } from "./curve.js";
import { denseBranches } from "./dense.js";
import { evaluateFloat } from "./float.js";
import { compileHolds, holds, relationsOf } from "./holds.js";
import { compileKeyPoints } from "./keyPoints.js";
import { caseBoundaries, withCases } from "./pieces.js";
import { restrictions } from "./restrictions.js";
import type { Scope } from "./scope.js";
import { elementsBetween, linksOf, type SetElement } from "./solveSet.js";

// Listing what's in a set of numbers over a range, to draw it on a number line.
// The sets solving gives are listed exactly. One given by a condition, as
// {x | cos x > x} is, is found by where the condition can change from true to
// false, exactly where that can be solved and by sampling where it can't.

/**
 * A `SetNumber` is a single number in a set, to draw as a dot on a number line.
 * You get them in the `numbers` of a {@link SetSample}.
 */
export interface SetNumber {
  /** Where it is on the number line, as an ordinary number. */
  readonly at: number;
  /**
   * The same number as exact math, such as `√2`, to show to a reader. It's missing
   * when that isn't known, as for a number that was only found by sampling.
   */
  readonly exact?: Node;
}

/**
 * A `SetInterval` is an unbroken stretch of a set, such as `x ≥ 2`, to draw as a
 * thick line on a number line. You get them in the `intervals` of a
 * {@link SetSample}.
 */
export interface SetInterval {
  /**
   * Where it starts. It can be `-Infinity` or lie outside your range, so cut it off
   * before drawing.
   */
  readonly from: number;
  /** Where it stops. It can be `Infinity` or lie outside your range, too. */
  readonly to: number;
  /**
   * Whether the set includes `from`: `true` for `x ≥ 2`, usually drawn as a filled
   * dot, and `false` for `x > 2`, drawn as an open one. It's `undefined` when this
   * isn't a real end of the set. The interval is only cut off there, by your range
   * or by a crowded stretch, so don't draw a dot.
   */
  readonly fromIncluded: boolean | undefined;
  /** Whether the set includes `to`, in the same way. */
  readonly toIncluded: boolean | undefined;
  /**
   * The start as exact math, such as `√2`, to show to a reader. It's missing when
   * it isn't known or there's no start.
   */
  readonly exactFrom?: Node;
  /** The end as exact math, in the same way. */
  readonly exactTo?: Node;
}

/**
 * A `SetSample` holds everything you need to draw a set of numbers on a number
 * line. You get one from the function that {@link compileSet} returns.
 *
 * Draw each of the `intervals` as a line, and each of the `numbers` as a dot.
 * The other two lists are for sets with numbers too close together to tell
 * apart, and are empty otherwise.
 */
export interface SetSample {
  /** The unbroken stretches of the set, in order. */
  readonly intervals: readonly SetInterval[];
  /**
   * The single numbers in the set that aren't part of an interval, in order.
   */
  readonly numbers: readonly SetNumber[];
  /**
   * Stretches with so many separate numbers that their dots would overlap, such as
   * the solutions of `sin(1000x) = 0` when you're zoomed out. Shade each one as a
   * whole. The intervals and numbers leave them out.
   */
  readonly crowded: readonly (readonly [from: number, to: number])[];
  /**
   * Stretches where the set has numbers everywhere, however far you zoom in, but
   * also gaps everywhere between them. The solutions of `(−1)^x > 0` are like
   * this: see {@link denseBranches} for why. `share` is how large a part of the
   * exponent's fractions are solutions, such as `⅓`, so you can shade more
   * faintly where there are fewer.
   */
  readonly dense: readonly {
    readonly from: number;
    readonly to: number;
    readonly share: number;
  }[];
}

type Range = readonly [from: number, to: number];
type Sampler = (range: Range, step: number) => SetSample;

const nothing: SetSample = {
  intervals: [],
  numbers: [],
  crowded: [],
  dense: [],
};

/** Numbers this many steps apart or less are too close together to tell apart. */
const apart = 4;
/** As many as this in a row, that is. Two or three can be told to be there. */
const crowd = 6;

/**
 * Turns a set of numbers, such as `{x | x² ≥ 4}` or `[2, 5)`, into intervals and
 * points you can draw on a number line. It's also a way to graph an equation or
 * inequality in one variable, even one that can't be solved, such as
 * `cos x = x`.
 *
 * Call `compileSet` once per set. It returns a function that you call with the
 * range that's in view and the smallest distance that matters, as in
 * `sample([-5, 5], 0.02)`. Call that again whenever the view changes. You get
 * back a {@link SetSample} with the set's `intervals` and separate `numbers`.
 *
 * There are two kinds of sets you can pass:
 *
 * - **A set that's already worked out**, such as an interval, a list of numbers,
 *   all the real numbers, or a union of those. It's what {@link solveSet} gives
 *   you, including endless solutions such as `{kπ | k ∈ ℤ}`. These are listed
 *   exactly, and an interval keeps its true ends even where they're outside the
 *   range.
 * - **A set described by a condition**, such as `{x | cos x > x}`. Write it with
 *   `setBuilder`, with the variable's domain as the real numbers. The condition
 *   can be an equation, an inequality, a chain, a system, or any of these
 *   combined with `and`, `or` and `not`.
 *
 * With a condition, the places where it starts and stops holding are solved for
 * when they can be. Otherwise they're found by sampling, so anything narrower
 * than `step` can be missed. Intervals are cut off at the ends of the range. One
 * that only touches an end, as `x ≥ 2` does in `[-2, 2]`, is still an interval,
 * with `from` and `to` both `2`.
 *
 * @param set - The set to draw, as a struct (an object that describes a piece of
 *   math). Make one with a function such as `setBuilder` from
 *   `@bamboo-math/structs`, or get one from {@link solveSet}.
 * @param scope - The values of any other symbols and functions in the set, such
 *   as `{ a: 2 }` for `{x | x > a}`. Pass `{}` if there are none.
 *
 * @returns A function that takes two arguments:
 *
 * - `range`: the lowest and highest number in view, as in `[-5, 5]`. Both are
 *   included.
 * - `step`: the smallest distance that matters, usually the width of a pixel.
 *   When six or more numbers in a row are each within four steps of the next,
 *   they're given as one `crowded` stretch.
 *
 * @throws TypeError if the set isn't one of these, such as a set-builder with two
 * variables. The returned function can throw it too. It does for endless
 * solutions that aren't evenly spaced, as {@link solveSet} gives for
 * `sin(x²) = 0`. Pass those as a condition instead: `{x | sin(x²) = 0}`.
 *
 * @example
 * ```ts
 * import { compileSet } from "@bamboo-math/compute";
 * import { call, constants, eq, setBuilder } from "@bamboo-math/structs";
 *
 * // {x | cos x = x}
 * const equation = eq(call(constants.cos, "x"), "x");
 * const set = setBuilder("x", [["x", constants.reals]], [equation]);
 *
 * const sample = compileSet(set, {});
 * sample([-5, 5], 0.02).numbers; // → [{ at: 0.7390851332151607 }]
 * ```
 */
export function compileSet(set: Node, scope: Scope): Sampler {
  if (set.kind === "apply" && set.operator === "union") {
    const parts = set.args.map((part) => compileSet(part, scope));
    return (range, step) =>
      spaced(joined(parts.map((part) => part(range, step))), step);
  }
  if (set.kind === "constant" && set.name === "reals") {
    const all = { from: -Infinity, to: Infinity };
    const ends = { fromIncluded: false, toIncluded: false };
    return () => ({ ...nothing, intervals: [{ ...all, ...ends }] });
  }
  if (set.kind === "interval") {
    const { lower, upper, lowerClosed, upperClosed } = set;
    const [from, to] = [
      evaluateFloat(lower, scope),
      evaluateFloat(upper, scope),
    ];
    // One with an end that isn't a real number has nothing in it.
    if (!(from <= to)) return () => nothing;
    const interval: SetInterval = {
      from,
      to,
      fromIncluded: lowerClosed,
      toIncluded: upperClosed,
      ...(Number.isFinite(from) && { exactFrom: lower }),
      ...(Number.isFinite(to) && { exactTo: upper }),
    };
    return ([low, high]) =>
      to < low || from > high ? nothing : { ...nothing, intervals: [interval] };
  }
  if (set.kind === "setBuilder") {
    const [binding, ...others] = set.bindings;
    const domain = binding?.domain;
    const isReal =
      !domain || (domain.kind === "constant" && domain.name === "reals");
    if (binding && others.length === 0 && isReal) {
      const name = symbolKey(binding.variable);
      const isVariable =
        set.element.kind === "symbol" && symbolKey(set.element) === name;
      if (!isVariable)
        throw new TypeError("The set's numbers can't be listed.");
      const [first, ...rest] = set.conditions;
      if (!first) return compileSet(constants.reals, scope);
      const condition = rest.length > 0 ? and(first, ...rest) : first;
      return whereHolds(condition as Condition, scope, name);
    }
  } else if (set.kind !== "finiteSet") {
    throw new TypeError(`A ${set.kind} isn't a set of numbers.`);
  }
  return ([from, to], step) => {
    const numbers = elementsBetween(set, scope, from, to);
    if (numbers) return spaced({ ...nothing, numbers }, step);
    // Either there are too many, or they can't be listed at all.
    if (elementsBetween(set, scope, from, to, Infinity)) {
      return { ...nothing, crowded: [[from, to]] };
    }
    throw new TypeError("The set's numbers can't be listed.");
  };
}

/** Several samples as one, in order. */
function joined(samples: readonly SetSample[]): SetSample {
  return {
    intervals: samples
      .flatMap(({ intervals }) => intervals)
      .sort((a, b) => a.from - b.from),
    numbers: samples
      .flatMap(({ numbers }) => numbers)
      .sort((a, b) => a.at - b.at),
    crowded: samples.flatMap(({ crowded }) => crowded),
    dense: samples.flatMap(({ dense }) => dense),
  };
}

/** `sample` with the numbers too close together to tell apart as stretches. */
function spaced(sample: SetSample, step: number): SetSample {
  const { numbers } = sample;
  const kept: SetNumber[] = [];
  const crowded: (readonly [number, number])[] = [...sample.crowded];
  for (let i = 0; i < numbers.length;) {
    let j = i;
    while (
      j + 1 < numbers.length &&
      numbers[j + 1]!.at - numbers[j]!.at < apart * step
    ) {
      j++;
    }
    if (j - i + 1 >= crowd) crowded.push([numbers[i]!.at, numbers[j]!.at]);
    else kept.push(...numbers.slice(i, j + 1));
    i = j + 1;
  }
  return { ...sample, numbers: kept, crowded };
}

/** Lists the values of `variable` where `condition` holds. */
function whereHolds(
  condition: Condition,
  scope: Scope,
  variable: string,
): Sampler {
  const found = denseBranches(condition, scope, variable);
  if (!found || "problem" in found) {
    return sampled(condition, scope, variable);
  }
  const { branches, where } = found;
  const solid =
    where.length > 0
      ? sampled(and(condition, not(and(...where))), scope, variable)
      : () => nothing;
  const parts = branches.map(({ node, share }) => ({
    share,
    sample: sampled(and(node as Condition, ...where), scope, variable),
  }));
  return (range, step) => {
    const rest = parts.map(({ share, sample }) => ({
      share,
      ...sample(range, step),
    }));
    // A branch's separate solutions are only the condition's if they're on that
    // branch, which its exponent says exactly.
    const numbers = rest
      .flatMap((part) => part.numbers)
      .filter(
        ({ exact }) =>
          exact && holds(condition, { ...scope, [variable]: exact }) === true,
      );
    const all = joined([solid(range, step), { ...nothing, numbers }]);
    return {
      ...all,
      // One that only touches the range has no stretch in it.
      dense: rest.flatMap(({ share, intervals }) =>
        intervals
          .filter(({ from, to }) => from < to || range[0] === range[1])
          .map(({ from, to }) => ({ from, to, share })),
      ),
    };
  };
}

/** Where a condition may start or stop holding. */
interface Cut {
  readonly at: number;
  readonly exact?: Node;
  /** The links whose sides are equal there. */
  readonly links: readonly number[];
}

/** The largest denominator of a solution told to be a fraction. */
const mostDenominator = 60;
/** The most cuts that are each tested exactly. */
const mostExact = 200;

/** Lists where a condition with nothing dense about it holds. */
function sampled(
  condition: Condition,
  scope: Scope,
  variable: string,
): Sampler {
  const links = relationsOf(condition).flatMap(linksOf);
  const compiled = links.map((link) => {
    const [left, right] = link.operands as [Node, Node];
    const difference = subtract(left, right);
    return {
      curve: compileCurve(difference, scope, variable),
      keyPoints: compileKeyPoints(difference, scope, variable),
      isEqual: compileHolds(link, scope, [variable]),
    };
  });
  // Where a side starts or stops having a value, or its cases change, as far as
  // that's solved.
  const edges = relationsOf(condition)
    .flatMap(({ operands }) => operands)
    .flatMap((side) => {
      const written = withCases(side, scope, variable);
      return [
        ...restrictions(side, scope, variable),
        ...((written && caseBoundaries(written, variable)) ?? []),
      ];
    })
    .flatMap((edge) => boundarySets(edge, variable) ?? []);
  const holdsAt = compileHolds(condition, scope, [variable]);
  const isIn = (t: number) => holdsAt(t) === true;

  /** The condition where the sides of some of its links are equal. */
  const equalAt = new Map<string, (t: number) => boolean>();
  const holdsWith = (equal: readonly number[], t: number) => {
    const key = equal.join();
    let test = equalAt.get(key);
    if (!test) {
      const holdsHere = compileHolds(settled(condition, equal), scope, [
        variable,
      ]);
      test = (at) => holdsHere(at) === true;
      equalAt.set(key, test);
    }
    return test(t);
  };

  /**
   * The fraction near `t` that solves `link`, if one with a small denominator
   * does, as 3 solves `2^x = 8`.
   */
  const fractionAt = (link: Relation, t: number): Node | undefined => {
    for (let q = 1; q <= mostDenominator; q++) {
      const p = Math.round(t * q);
      if (Math.abs(p / q - t) > 1e-9 * Math.max(1, Math.abs(t))) continue;
      if (!Number.isSafeInteger(p)) return undefined;
      const exact = rational(p, q);
      const solves = holds(link, { ...scope, [variable]: exact }) === true;
      return solves ? exact : undefined;
    }
    return undefined;
  };

  /** Where the condition may change between `from` and `to`. */
  const changes = ([from, to]: Range, step: number) => {
    const range = { [variable]: [from, to] as const };
    const cuts: Cut[] = [];
    /** Where a link's sides go back and forth past each other too fast. */
    const crowded: [number, number][] = [];
    for (const [i, { curve, keyPoints, isEqual }] of compiled.entries()) {
      for (const band of curve(range, step).bands) {
        const passes = band.some(({ low, high }) => low <= 0 && high >= 0);
        if (passes) crowded.push([band[0]!.t, band.at(-1)!.t]);
      }
      for (const { kinds, t, exactT } of keyPoints(range, step / 2)) {
        // A turn that comes to 0 is one too, which sampling only finds as a turn.
        if (!kinds.includes("zero") && isEqual(t) !== true) continue;
        const exact = exactT ?? fractionAt(links[i]!, t);
        cuts.push({ at: t, exact, links: [i] });
      }
    }
    for (const { set } of edges) {
      const found: SetElement[] = elementsBetween(set, scope, from, to) ?? [];
      cuts.push(...found.map(({ at, exact }) => ({ at, exact, links: [] })));
    }

    // Whatever else it changes at is between two samples it differs at.
    const known = cuts.map(({ at }) => at).sort((a, b) => a - b);
    let next = 0;
    let last = { t: from, holds: isIn(from) };
    const count = Math.max(Math.ceil((to - from) / step), 1);
    for (let k = 1; k <= count; k++) {
      // Off to one side, since what's special is often at a multiple.
      const t = k === count ? to : from + (to - from) * ((k + 0.137) / count);
      const here = { t, holds: isIn(t) };
      while (next < known.length && known[next]! < last.t) next++;
      const isKnown = next < known.length && known[next]! <= t;
      if (here.holds !== last.holds && !isKnown) {
        let [a, b] = [last.t, t];
        for (let i = 0; i < 60; i++) {
          const middle = (a + b) / 2;
          if (middle <= a || middle >= b) break;
          if (isIn(middle) === last.holds) a = middle;
          else b = middle;
        }
        cuts.push({ at: last.holds ? a : b, links: [] });
      }
      last = here;
    }

    return { cuts, crowded };
  };

  /**
   * What's in the set at `end`, an end of the range, by what's on both sides
   * of it: a number on its own, or an interval, cut off to only `end`.
   */
  const around = (end: number, step: number): SetSample => {
    const wide: Range = [end - step, end + step];
    const { intervals, numbers } = stretches(
      merged(changes(wide, step).cuts, ...wide),
    );
    const number = numbers.find(({ at }) => isEnd(at, end));
    if (number) return { ...nothing, numbers: [{ ...number, at: end }] };
    for (const interval of intervals) {
      const { from, to, fromIncluded, toIncluded } = interval;
      const [starts, stops] = [isEnd(from, end), isEnd(to, end)];
      if (starts ? !fromIncluded : from > end) continue;
      if (stops ? !toIncluded : to < end) continue;
      const { exactFrom, exactTo } = interval;
      const here: SetInterval = {
        from: end,
        to: end,
        fromIncluded: starts ? true : undefined,
        toIncluded: stops ? true : undefined,
        ...(starts && exactFrom && { exactFrom }),
        ...(stops && exactTo && { exactTo }),
      };
      return { ...nothing, intervals: [here] };
    }
    return nothing;
  };

  return ([from, to], step) => {
    if (from === to) return around(from, step);
    const { cuts, crowded } = changes([from, to], step);
    const inside = stretches(merged(cuts, from, to));
    // An end that's in the set, with nothing in it just inside the range,
    // depends on what's past the range.
    const mayBeIn = (end: number) =>
      isIn(end) || cuts.some(({ at }) => isEnd(at, end));
    const { intervals } = inside;
    const parts = [inside];
    if (intervals[0]?.from !== from && mayBeIn(from)) {
      parts.unshift(around(from, step));
    }
    if (intervals.at(-1)?.to !== to && mayBeIn(to)) {
      parts.push(around(to, step));
    }
    return spaced(without(crowded, joined(parts)), step);
  };

  /** What's in the set, given everywhere it can change. */
  function stretches(cuts: readonly Cut[]): SetSample {
    const inner = cuts.slice(1, -1);
    const isExact = inner.length <= mostExact;
    /** Each cut, then the stretch after it, and whether each is in the set. */
    const pieces: { cut?: Cut; holds: boolean }[] = [];
    for (const [i, cut] of cuts.entries()) {
      const { at, exact, links: equal } = cut;
      const isOuter = i === 0 || i + 1 === cuts.length;
      pieces.push({
        cut,
        // Rounding can leave sides that are equal there only nearly so, or give
        // one a value where it has none, as tan x has at π/2.
        holds:
          !isOuter && exact && isExact
            ? holds(condition, { ...scope, [variable]: exact }) === true
            : equal.length > 0
              ? holdsWith(equal, at)
              : isIn(at),
      });
      const after = cuts[i + 1];
      if (after) pieces.push({ holds: isIn((at + after.at) / 2) });
    }
    const intervals: SetInterval[] = [];
    const numbers: SetNumber[] = [];
    for (let i = 0; i < pieces.length; i++) {
      if (!pieces[i]!.holds) continue;
      let j = i;
      while (pieces[j + 1]?.holds) j++;
      const [first, end] = [pieces[i]!, pieces[j]!];
      if (i === j && first.cut) {
        // Only the range's end, which `around` tells about.
        if (i === 0 || i + 1 === pieces.length) continue;
        const { at, exact } = first.cut;
        numbers.push({ at, ...(exact && { exact }) });
        continue;
      }
      // An open end is at the cut beside the stretch.
      const start = first.cut ?? pieces[i - 1]!.cut!;
      const stop = end.cut ?? pieces[j + 1]!.cut!;
      intervals.push({
        from: start.at,
        to: stop.at,
        fromIncluded: start === cuts[0] ? undefined : first.cut !== undefined,
        toIncluded: stop === cuts.at(-1) ? undefined : end.cut !== undefined,
        ...(start.exact && { exactFrom: start.exact }),
        ...(stop.exact && { exactTo: stop.exact }),
      });
      i = j;
    }
    return { ...nothing, intervals, numbers };
  }
}

/** Whether a cut is at an end of the range, but for rounding. */
const isEnd = (at: number, end: number) =>
  Math.abs(at - end) <= 1e-12 * Math.max(1, Math.abs(end));

/** Cuts in order, each once, with one at each end of the range. */
function merged(cuts: readonly Cut[], from: number, to: number): Cut[] {
  const result: Cut[] = [{ at: from, links: [] }];
  const isSame = (a: number, b: number) =>
    Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  for (const cut of [...cuts].sort((a, b) => a.at - b.at)) {
    if (cut.at <= from || cut.at >= to) continue;
    if (isEnd(cut.at, from) || isEnd(cut.at, to)) continue;
    const last = result.at(-1)!;
    if (result.length > 1 && isSame(last.at, cut.at)) {
      // An exact one is right where the other is only near.
      const best = last.exact ? last : cut.exact ? cut : last;
      const links = [...new Set([...last.links, ...cut.links])];
      result[result.length - 1] = { ...best, links };
    } else result.push(cut);
  }
  result.push({ at: to, links: [] });
  return result;
}

/** `sample` with `crowded` stretches in place of what's in them. */
function without(
  crowded: readonly (readonly [number, number])[],
  sample: SetSample,
): SetSample {
  if (crowded.length === 0) return sample;
  const spans: [number, number][] = [];
  for (const [from, to] of [...crowded].sort((a, b) => a[0] - b[0])) {
    const last = spans.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else spans.push([from, to]);
  }
  let { intervals } = sample;
  for (const [from, to] of spans) {
    intervals = intervals.flatMap((interval): SetInterval[] => {
      if (interval.to <= from || interval.from >= to) return [interval];
      const { exactFrom: _from, ...open } = interval;
      const { exactTo: _to, ...shut } = interval;
      return [
        ...(interval.from < from
          ? [{ ...shut, to: from, toIncluded: undefined }]
          : []),
        ...(interval.to > to
          ? [{ ...open, from: to, fromIncluded: undefined }]
          : []),
      ];
    });
  }
  return {
    ...sample,
    intervals,
    numbers: sample.numbers.filter(
      ({ at }) => !spans.some(([from, to]) => at >= from && at <= to),
    ),
    crowded: spans,
  };
}

/**
 * `condition` with the links numbered in `equal`, as `relationsOf` and
 * `linksOf` list them, put as true or false for sides that are equal.
 */
function settled(condition: Condition, equal: readonly number[]): Condition {
  let next = 0;
  const settle = (relation: Relation): Condition => {
    const links = linksOf(relation).map((link, i): Condition => {
      const operator = relation.operators[i]!;
      if (!equal.includes(next++)) return { ...link, operators: [operator] };
      const holdsThere =
        operator === "eq" || operator === "le" || operator === "ge";
      return holdsThere ? eq(0, 0) : ne(0, 0);
    });
    return links.length === 1 ? links[0]! : and(...links);
  };
  if (condition.kind === "relation") return settle(condition);
  if (condition.kind === "system") {
    return and(...condition.relations.map(settle));
  }
  return mapNodes(condition, (node) =>
    node.kind === "relation" ? settle(node) : node,
  ) as Condition;
}
