import {
  and,
  eq,
  equals,
  freeSymbols,
  symbolKey,
  type Condition,
  type Node,
  type Relation,
} from "@bamboo-math/structs";
import { clipped, distance, zerosAlong, type Place } from "./along.js";
import {
  boundsOf,
  type Field,
  differenceField,
  isEquation,
  type Bound,
} from "./bounds.js";
import type { BandPoint } from "./bands.js";
import { compileCurve, type CurvePoint } from "./curve.js";
import { denseBranches } from "./dense.js";
import { crowdedCells, type Area } from "./crowded.js";
import { compileFloatOf, evaluateFloat } from "./float.js";
import {
  grainOf,
  joinedGrain,
  type GrainOptions,
  type RegionGrain,
} from "./grain.js";
import { compileHolds, relationsOf } from "./holds.js";
import { inline } from "./inline.js";
import { compileLevels, type Leveled } from "./level.js";
import { splitLinks, type Links } from "./links.js";
import type { Scope } from "./scope.js";
import { solveFor } from "./solve.js";
import { linesBetween, signChange, type SurfaceStep } from "./surface.js";
import { traceZeros } from "./trace.js";

// Sampling the region of the plane where a condition holds, for a graph.
//
// When each relation's boundary can be solved for one of the variables, the
// boundaries are curves. They cut each thin column across the region into
// stretches where the condition holds throughout or fails throughout, however
// close together they are. Otherwise the plane is cut into triangles, which
// are cut again along the boundaries, found by where a relation starts to
// fail, as a solid's are.

/** A place in the plane, from {@link compileRegion}: the values of the two variables, in order. */
export type RegionPoint = readonly [number, number];

/** An unbroken stretch of a region's boundary, from {@link compileRegion}. */
export interface RegionSide {
  /** The places along it, to draw as one line. */
  readonly line: readonly RegionPoint[];
  /**
   * Whether the side is part of the region, as it is for
   * `y ≤ x²` and isn't for `y < x²`.
   */
  readonly included: boolean;
}

/**
 * A stretch of a region's boundary that goes back and forth more often than
 * it's sampled, from {@link compileRegion}: the two ends of what it covers,
 * at each place along it.
 */
export type RegionBand = readonly (readonly [RegionPoint, RegionPoint])[];

/**
 * A rectangle a region's boundary goes all through, from
 * {@link compileRegion}: the corners where both variables are least, and
 * greatest.
 */
export type RegionArea = Area;

/**
 * A region sampled over a rectangle, ready to draw,
 * from the function {@link compileRegion} returns.
 */
export interface RegionSample {
  /** Two numbers for each vertex: the values of the variables, in order. */
  readonly positions: Float64Array;
  /**
   * Three vertices for each triangle, by number. The
   * triangles fill the region, and none overlap.
   */
  readonly triangles: Uint32Array;
  /** The region's boundary, but for where the rectangle cuts it off. */
  readonly sides: readonly RegionSide[];
  /**
   * Where the boundary goes back and forth more often than it's sampled, as
   * `y < cos(2^x)`'s does past some `x`. A boundary drawn with a line covers
   * all of it, so each is to be filled. They can go past the rectangle. Only
   * solved boundaries have them.
   */
  readonly bands: readonly RegionBand[];
  /**
   * Where a boundary that isn't solved has lines closer together than a step
   * or two, as `sin(x² + y²) = cos(xy)` does far out. They're to be filled,
   * and half a line's width past them. It goes through every half step of
   * each, and `sides` leaves these places out.
   */
  readonly areas: readonly RegionArea[];
  /**
   * How the boundary's lines go in `areas`, if asked for, to draw them there as
   * waves that can be seen.
   */
  readonly grain?: RegionGrain;
  /**
   * Where a boundary stops or has a hole at a place that isn't in the region,
   * as `y < √x`'s and `y < x²/x`'s do at `(0, 0)`. Only solved boundaries have
   * them.
   */
  readonly holes: readonly RegionPoint[];
  /**
   * Where a boundary stops at a place that's in the region, as `y ≤ √x`'s
   * does at `(0, 0)`. Only solved boundaries have them, and not where two meet.
   * For an equation, the solutions that stand apart from any line.
   */
  readonly dots: readonly RegionPoint[];
  /**
   * The asymptotes of its boundaries, each a line where
   * `variable` has the value `at`. Only solved boundaries have them.
   */
  readonly asymptotes: readonly {
    readonly variable: string;
    readonly at: number;
  }[];
}

type Ranges = readonly [readonly [number, number], readonly [number, number]];
type Lines = readonly [number | readonly number[], number | readonly number[]];

const empty: RegionSample = {
  positions: new Float64Array(),
  triangles: new Uint32Array(),
  sides: [],
  holes: [],
  dots: [],
  bands: [],
  areas: [],
  asymptotes: [],
};

/**
 * Prepares the region where `condition` holds, in two
 * `variables`, for drawing, and returns a function that samples it over a
 * rectangle. Calling that function with `(ranges, step)` gives triangles that
 * fill the region and the lines along its sides, from samples at every
 * multiple of `step` in each variable's range, and at both ends.
 *
 * The condition can be an inequality, a chain such as `0 < y < x²`, a system,
 * or any of these combined with `and`, `or` and `not`.
 *
 * It can also be a single equation, such as `y³ + y = x³ + x`, whose graph is
 * its sides alone, with nothing between them, unless it holds all over some
 * area, as `|x| = x` does. Nothing has to be solved for, so
 * this draws equations {@link solveFor} can't solve. The curve is found where
 * the two sides of the equation cross or touch between neighboring samples.
 * One that can be solved is better drawn with {@link compileCurve}, which
 * finds exactly where it starts, stops and breaks.
 *
 * An inequality's boundaries are solved for when they can be, all for the same variable,
 * and drawn as {@link compileCurve} draws curves. Then even a part of the
 * region far narrower than `step` is found, as between `y = x²` and
 * `y = 1.001x²`. When they can't, as for `sin(xy) > 0`, they're found where
 * the condition starts to fail between two neighboring samples, so anything
 * narrower than `step` can be missed.
 *
 * Solutions that are only dense, as those of `y < (−1)^x` are, fill nothing
 * and aren't part of the region: {@link denseBranches} finds those.
 *
 * To make the samples closer in some places than others, `step` can instead
 * list the places to sample at along each variable, as `{ x: […], y: […] }`.
 *
 * With `grain`, the sample also has which way the boundary's lines go where
 * they're too close together to see, and how evenly they're spaced, for waves
 * that are `long` from one to the next.
 *
 * @example
 * ```ts
 * import { compileRegion } from "@bamboo-math/compute";
 * import { le, power } from "@bamboo-math/structs";
 *
 * const sample = compileRegion(le("y", power("x", 2)), {}, ["x", "y"]);
 * const { positions, triangles, sides } = sample({ x: [-5, 5], y: [-5, 5] }, 0.1);
 * // sides → one, along y = x², that's included
 * ```
 */
export function compileRegion(
  condition: Node,
  scope: Scope,
  variables: readonly [string, string],
): (
  ranges: Readonly<Record<string, readonly [number, number]>>,
  step: SurfaceStep,
  grain?: GrainOptions,
) => RegionSample {
  // The variables are what the function is given, whatever the scope says.
  const outer = Object.fromEntries(
    Object.entries(scope).filter(([name]) => !variables.includes(name)),
  );
  const found = denseBranches(condition, outer, variables);
  const dense = found && "branches" in found ? found.where : undefined;
  const sample = samplerOf(condition, dense, outer, variables);
  return (ranges, step, grain) => {
    const each = variables.map((name) => {
      const range = ranges[name];
      const places = typeof step === "number" ? step : step[name];
      if (!range || places === undefined) {
        throw new TypeError(`The region needs a range and step for ${name}.`);
      }
      return [range, places] as const;
    }) as [readonly [Ranges[0], Lines[0]], readonly [Ranges[1], Lines[1]]];
    return sample([each[0][0], each[1][0]], [each[0][1], each[1][1]], grain);
  };
}

type Sampler = (
  ranges: Ranges,
  steps: Lines,
  grain?: GrainOptions,
) => RegionSample;

/** The sampler that suits a condition, given where it's only dense. */
function samplerOf(
  condition: Node,
  dense: readonly Condition[] | undefined,
  scope: Scope,
  variables: readonly [string, string],
): Sampler {
  if (dense?.length === 0) return () => empty;
  const links = splitLinks(condition, scope, variables);
  if (links === "never") return () => empty;
  if (!links || dense) {
    return calmSampler(condition, dense, links, scope, variables);
  }
  if (links.equations.length + links.exclusions.length === 0) {
    return calmSampler(condition, dense, links, scope, variables);
  }
  const levelsOn = compileLevels(links, scope, variables);
  const calm = calmSampler(condition, dense, links, scope, variables);
  return (ranges, steps, grain) => {
    const grid = ranges.map(([from, to], i) =>
      linesBetween(from, to, steps[i]!),
    );
    const leveled = levelsOn(grid);
    const sampler = leveled ? filledSampler(leveled, scope, variables) : calm;
    return sampler(ranges, steps, grain);
  };
}

/** A sampler of a condition with a relation that's equal all over some area. */
function filledSampler(
  { links, level }: Leveled,
  scope: Scope,
  variables: readonly [string, string],
): Sampler {
  if (links.equations.length > 0) return tracedLinks(links, scope, variables);
  const { exclusions, inequalities } = links;
  const region = sampledRegion(
    and(...inequalities),
    undefined,
    scope,
    variables,
  );
  // Curves of its own elsewhere, as (|x| − x)(x + y) = 0 has.
  const curves = level.map(({ link, rest }) => {
    const isEqual = link.operators[0] === "eq";
    const others = inequalities.filter((each) => each !== link);
    const equation: Relation = { ...link, operators: ["eq"] };
    const sampler = tracedLinks(
      { equations: [equation], exclusions, inequalities: others },
      scope,
      variables,
      rest,
    );
    return { isEqual, sampler };
  });
  return withExclusions(
    links,
    (ranges, steps, grain) => {
      const sample = region(ranges, steps, grain);
      const found = curves.map(({ isEqual, sampler }) => ({
        isEqual,
        part: sampler(ranges, steps),
      }));
      // One beside a side is only where rounding makes the side uneven.
      const near = ranges.map(([from, to], axis) => {
        const step = steps[axis]!;
        const by = typeof step === "number" ? step : (to - from) / step.length;
        return 1.5 * by;
      });
      const isApart = (dot: RegionPoint) =>
        !sample.sides.some(({ line }) =>
          line.some((p) =>
            p.every((t, axis) => Math.abs(t - dot[axis]!) < near[axis]!),
          ),
        );
      const dots = (equal: boolean) =>
        found
          .flatMap(({ isEqual, part }) => (isEqual === equal ? part.dots : []))
          .filter(isApart);
      return {
        ...sample,
        sides: [
          ...sample.sides,
          ...found.flatMap(({ isEqual, part }) =>
            part.sides.map(({ line }) => ({ line, included: isEqual })),
          ),
        ],
        dots: distinct([...sample.dots, ...dots(true)]),
        holes: distinct([...sample.holes, ...dots(false)]),
      };
    },
    scope,
    variables,
  );
}

/** The sampler for a condition with no relation equal all over some area. */
function calmSampler(
  condition: Node,
  dense: readonly Condition[] | undefined,
  links: Links | undefined,
  scope: Scope,
  variables: readonly [string, string],
): Sampler {
  if (isEquation(condition)) return tracedEquation(condition, scope, variables);
  if (links && links.equations.length > 1) {
    return tracedLinks(links, scope, variables);
  }
  const solved = solvedRegion(condition, dense, scope, variables);
  if (!links)
    return solved ?? sampledRegion(condition, dense, scope, variables);
  if (links.equations.length > 0) {
    return solved
      ? onlyEquation(links, solved, scope, variables)
      : tracedLinks(links, scope, variables);
  }
  return withEqual(
    links,
    solved ??
      withExclusions(
        links,
        sampledRegion(and(...links.inequalities), dense, scope, variables),
        scope,
        variables,
      ),
    scope,
    variables,
  );
}

/**
 * A sampler of an equation's solved curve, cut down to where all else holds. It
 * leaves out the sides of what cuts it down, which it has none of, and has the
 * holes `≠` leaves in it.
 */
function onlyEquation(
  { equations, exclusions }: Links,
  sampler: Sampler,
  scope: Scope,
  variables: readonly [string, string],
): Sampler {
  const compile = (node: Node) => compileFloatOf(node, scope, variables);
  const [field, ...lefts] = [...equations, ...exclusions].map((link) =>
    differenceField(link, compile),
  );
  return (ranges, steps, grain) => {
    const sample = sampler(ranges, steps, grain);
    const sides = sample.sides.filter(({ included }) => included);
    if (lefts.length === 0) return { ...sample, sides };
    // Each stops short of a hole, so they're looked for in all of the curve.
    const whole = tracedEquation(equations[0]!, scope, variables);
    const traced = whole(ranges, steps).sides;
    const holes = traced.flatMap(({ line }) =>
      lefts.flatMap((left) => zerosAlong(line, left, [field!]).points),
    );
    const isBeside = (hole: Place) => {
      const [u, v] = [0, 1].map((axis) => {
        const step = steps[axis]!;
        const [from, to] = ranges[axis]!;
        return (
          2 * (typeof step === "number" ? step : (to - from) / step.length)
        );
      }) as [number, number];
      return sides.some(({ line }) =>
        line.some(
          ([x, y]) => Math.abs(x - hole[0]!) < u && Math.abs(y - hole[1]!) < v,
        ),
      );
    };
    return {
      ...sample,
      sides,
      holes: distinct([
        ...sample.holes,
        ...(holes.filter(isBeside) as unknown as RegionPoint[]),
      ]),
    };
  };
}

/** How much area a sampled region has. */
function areaOf({ positions: p, triangles }: RegionSample): number {
  let area = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => 2 * triangles[i + k]!) as [
      number,
      number,
      number,
    ];
    area +=
      Math.abs(
        (p[b]! - p[a]!) * (p[c + 1]! - p[a + 1]!) -
          (p[c]! - p[a]!) * (p[b + 1]! - p[a + 1]!),
      ) / 2;
  }
  return area;
}

/**
 * A sampler that finds what there is of a region with no area, where each `≤`
 * only comes to be equal, as `x² + y² ≤ 0` does at one point.
 */
function withEqual(
  { equations, exclusions, inequalities }: Links,
  sampler: Sampler,
  scope: Scope,
  variables: readonly [string, string],
): Sampler {
  const others = [...equations, ...exclusions];
  const parts = inequalities.flatMap((link, i) =>
    link.operators[0] === "le" || link.operators[0] === "ge"
      ? tracedLinks(
          {
            equations: [{ ...link, operators: ["eq"] }],
            exclusions: others,
            inequalities: inequalities.filter((_, k) => k !== i),
          },
          scope,
          variables,
        )
      : [],
  );
  if (parts.length === 0) return sampler;
  return (ranges, steps, grain) => {
    const sample = sampler(ranges, steps, grain);
    const all = ranges.reduce((area, [from, to]) => area * (to - from), 1);
    if (areaOf(sample) > 1e-9 * all || sample.areas.length > 0) return sample;
    const found = parts.map((part) => part(ranges, steps));
    const sides = found.flatMap((part) => part.sides);
    const dots = distinct(found.flatMap((part) => part.dots));
    if (sides.length + dots.length === 0) return sample;
    // Where a solved boundary is nearly a point, it's lines too short to see.
    return { ...empty, sides, dots, holes: found.flatMap((p) => p.holes) };
  };
}

/** A sampler that also finds what each `≠` leaves out of a region. */
function withExclusions(
  { exclusions, inequalities }: Links,
  sampler: Sampler,
  scope: Scope,
  variables: readonly [string, string],
): Sampler {
  const parts = exclusions.map((link) =>
    tracedLinks(
      {
        equations: [{ ...link, operators: ["eq"] }],
        exclusions: [],
        inequalities,
      },
      scope,
      variables,
    ),
  );
  if (parts.length === 0) return sampler;
  return (ranges, steps, grain) => {
    const sample = sampler(ranges, steps, grain);
    const found = parts.map((part) => part(ranges, steps));
    return {
      ...sample,
      sides: [
        ...sample.sides,
        ...found
          .flatMap((part) => part.sides)
          .map(({ line }) => ({ line, included: false })),
      ],
      holes: [...sample.holes, ...distinct(found.flatMap((part) => part.dots))],
    };
  };
}

/** `points` without repeats. */
const distinct = (points: readonly RegionPoint[]) =>
  points.filter(
    (p, i) =>
      points.findIndex(
        (q) => distance(p, q) <= 1e-9 * Math.max(1, ...p.map(Math.abs)),
      ) === i,
  );

/**
 * A sampler of equations that all have to hold, with whatever else does: the
 * first one's curve, or where it meets the others, cut down to where the rest
 * holds. `instead` is what to trace in place of the first one's difference.
 */
function tracedLinks(
  { equations, exclusions, inequalities }: Links,
  scope: Scope,
  variables: readonly [string, string],
  instead?: Field,
): Sampler {
  const compile = (node: Node) => compileFloatOf(node, scope, variables);
  const [first, ...rest] = equations.map((e) => differenceField(e, compile));
  const lefts = exclusions.map((link) => differenceField(link, compile));
  const curve = tracedEquation(equations[0]!, scope, variables, instead);
  const tests = inequalities.map((link) =>
    compileHolds(link, scope, variables),
  );
  const isIn = ([u, v]: Place) => tests.every((test) => test(u!, v!) === true);
  const isLeftOut = (at: Place) => lefts.some((field) => isNear(field, at));
  return (ranges, steps) => {
    const { sides, dots, areas } = curve(ranges, steps);
    let lines: Place[][] = sides.map(({ line }) => [...line]);
    let points: Place[] = [...dots];
    for (const [i, field] of rest.entries()) {
      const others = [first!, ...rest.slice(0, i)];
      const found = lines.map((line) => zerosAlong(line, field, others));
      points = [
        ...points.filter((at) => isNear(field, at)),
        ...found.flatMap((each) => each.points),
      ];
      lines = found.flatMap((each) => each.lines);
    }
    const kept = lines.flatMap((line) => clipped(line, isIn));
    const holes = kept.flatMap((line) =>
      lefts.flatMap((field) => zerosAlong(line, field, [first!]).points),
    );
    const isShown = (at: Place) => isIn(at) && !isLeftOut(at);
    return {
      ...empty,
      sides: kept
        // One `≠` leaves out all along isn't there at all.
        .filter((line) => !line.every(isLeftOut))
        .map((line) => ({
          line: line as unknown as RegionPoint[],
          included: true,
        })),
      dots: distinct(points.filter(isShown) as unknown as RegionPoint[]),
      holes: distinct(holes as unknown as RegionPoint[]),
      // A place where nothing can be told apart is where all of it is.
      areas: rest.length > 0 ? [] : areas,
    };
  };
}

/** Whether a function is 0 at a place, or as near as finding it comes. */
const isNear = (field: (at: Place) => number, at: Place) =>
  Math.abs(field(at)) <= 1e-7 * Math.max(1, ...at.map(Math.abs));

/** Where a condition's relations may start or stop holding, solved. */
interface Boundaries {
  /** Which of the variables the curves run along: 0 or 1. */
  readonly along: 0 | 1;
  /** The other variable, given by the one they run along. */
  readonly curves: readonly Node[];
  /** Values of the one they run along where a boundary runs straight across. */
  readonly across: readonly Node[];
  /** More of those, where a curve was divided by something that's 0. */
  readonly breaks: readonly Node[];
}

/** Each relation's boundary solved for one of the variables, if all can be. */
function boundariesOf(
  links: readonly Node[],
  variables: readonly [string, string],
): Boundaries | undefined {
  for (const along of [0, 1] as const) {
    const [t, v] = [variables[along], variables[1 - along]!];
    const curves: Node[] = [];
    const across: Node[] = [];
    const breaks: Node[] = [];
    const solved = links.every((link) => {
      const names = freeSymbols(link).map(symbolKey);
      // One with neither variable holds everywhere or nowhere.
      if (!names.includes(t) && !names.includes(v)) return true;
      const solving = solveFor(link, names.includes(v) ? v : t);
      if (solving.problem) return false;
      (names.includes(v) ? curves : across).push(...solving.solutions);
      for (const relation of solving.where.flatMap(relationsOf)) {
        if (relation.operators.join() !== "ne") continue;
        const zero = eq(relation.operands[0]!, relation.operands[1]!);
        breaks.push(...solveFor(zero, t).solutions);
      }
      return true;
    });
    if (!solved) continue;
    const once = (nodes: readonly Node[]) =>
      nodes.filter(
        (node, i) => nodes.findIndex((other) => equals(node, other)) === i,
      );
    return {
      along,
      curves: once(curves),
      across: once(across),
      breaks: once(breaks),
    };
  }
  return undefined;
}

/** The equation at the boundary of each link of each relation. */
const linksOf = (condition: Node): Node[] =>
  relationsOf(condition).flatMap(({ operands }) =>
    operands.slice(1).map((right, i) => eq(operands[i]!, right)),
  );

/** How many places in each step of a band are tested for the region. */
const tries = 48;

/** A sampler of a region by its boundaries, or nothing if they can't be solved. */
function solvedRegion(
  condition: Node,
  dense: readonly Condition[] | undefined,
  scope: Scope,
  variables: readonly [string, string],
): Sampler | undefined {
  const written = inline(condition, scope, variables) ?? condition;
  const boundaries =
    boundariesOf(linksOf(condition), variables) ??
    boundariesOf(linksOf(written), variables);
  const edges = boundariesOf((dense ?? []).flatMap(linksOf), variables);
  if (!boundaries || (dense && !edges)) return undefined;
  const { along } = boundaries;
  const t = variables[along];
  /** A place, given where it is along and across. */
  const at = (a: number, b: number): [number, number] =>
    along === 0 ? [a, b] : [b, a];

  const holdsAt = compileHolds(condition, scope, variables);
  const denseAt = dense?.map((c) => compileHolds(c, scope, variables));
  const inRegion = (a: number, b: number) =>
    holdsAt(...at(a, b)) === true &&
    !denseAt?.every((test) => test(...at(a, b)) === true);

  const compile = (node: Node) => {
    const compiled = compileFloatOf(node, scope, [t]);
    return (a: number) => compiled([a]);
  };
  // Where it's dense changes across a column only if its edges run along too.
  const cuts = [
    ...boundaries.curves,
    ...(edges?.along === along ? edges.curves : []),
  ].map(compile);
  const curves = boundaries.curves.map((node) => compileCurve(node, scope, t));
  const valuesOf = (nodes: readonly Node[]) =>
    nodes.map((node) => evaluateFloat(node, scope)).filter(Number.isFinite);
  const across = valuesOf(boundaries.across);
  const breaks = valuesOf(boundaries.breaks);

  return (ranges, steps) => {
    const [[start, end], [low, high]] = [ranges[along], ranges[1 - along]!];
    const stepAlong = steps[along]!;
    const size = (range: readonly [number, number], step: Lines[number]) =>
      typeof step === "number"
        ? step
        : (range[1] - range[0]) / (step.length + 1);
    const stepOf = [size(ranges[0], steps[0]), size(ranges[1], steps[1])];
    const wide = stepOf[1 - along]!;
    const sampled = curves.map((curve) =>
      curve({ [t]: [start, end] }, stepOf[along]! / 4),
    );
    /** What a curve covers at a place where it's too dense to sample. */
    const bandAt = (k: number, a: number): BandPoint | undefined => {
      const band = sampled[k]?.bands.find(
        (points) => points[0]!.t <= a && a <= points.at(-1)!.t,
      );
      if (!band) return undefined;
      let [first, last] = [0, band.length - 1];
      while (last - first > 1) {
        const middle = (first + last) >> 1;
        if (band[middle]!.t <= a) first = middle;
        else last = middle;
      }
      return a - band[first]!.t < band[last]!.t - a ? band[first] : band[last];
    };
    // Columns end on what runs straight across, and where a curve starts, stops
    // or has a pole, so nothing starts or stops within one.
    const straight = [
      ...across,
      ...breaks,
      ...sampled.flatMap(({ pieces, bands }) =>
        [...pieces, ...bands].flatMap((part) => [part[0]!.t, part.at(-1)!.t]),
      ),
    ].filter((a) => a > start && a < end);
    const columns = [
      ...new Set([...linesBetween(start, end, stepAlong), ...straight]),
    ].sort((a, b) => a - b);

    const positions: number[] = [];
    const triangles: number[] = [];
    const clamped = (b: number) => Math.min(Math.max(b, low), high);
    for (let i = 0; i + 1 < columns.length; i++) {
      const [left, right] = [columns[i]!, columns[i + 1]!];
      const middle = (left + right) / 2;
      // Just inside, since at a pole a curve's value may be the other side's.
      const inset = 1e-6 * (right - left);
      const edgesHere = [
        { at: low, left: low, right: low },
        ...cuts.flatMap((cut, k) => {
          const band = bandAt(k, middle);
          if (band) {
            const [l, r] = [left + inset, right - inset].map(
              (a) => bandAt(k, a) ?? band,
            ) as [BandPoint, BandPoint];
            return (["low", "high"] as const).map((edge) => ({
              at: clamped(band[edge]),
              left: clamped(l[edge]),
              right: clamped(r[edge]),
            }));
          }
          const here = cut(middle);
          if (Number.isNaN(here)) return [];
          const [l, r] = [cut(left + inset), cut(right - inset)];
          return {
            at: clamped(here),
            left: clamped(Number.isNaN(l) ? here : l),
            right: clamped(Number.isNaN(r) ? here : r),
          };
        }),
        { at: high, left: high, right: high },
      ].sort((a, b) => a.at - b.at);
      for (let k = 0; k + 1 < edgesHere.length; k++) {
        const [from, to] = [edgesHere[k]!, edgesHere[k + 1]!];
        if (!(to.at > from.at)) continue;
        if (!inRegion(middle, (from.at + to.at) / 2)) continue;
        // Curves that cross within the column meet at its side.
        const first = positions.length / 2;
        const ends = (a: number, l: number, h: number) =>
          l <= h
            ? [at(a, l), at(a, h)]
            : [at(a, (l + h) / 2), at(a, (l + h) / 2)];
        positions.push(
          ...ends(left, from.left, to.left).flat(),
          ...ends(right, from.right, to.right).flat(),
        );
        triangles.push(first, first + 2, first + 1);
        triangles.push(first + 1, first + 2, first + 3);
      }
    }

    const sides: RegionSide[] = [];
    const bands: RegionBand[] = [];
    const holes: RegionPoint[] = [];
    const dots: RegionPoint[] = [];
    const asymptotes = new Set<number>();

    /**
     * Adds the parts of a line where the region is on it, or beside it: `away`
     * is the way to look and how far. The region's on neither side of the rest.
     */
    const addSides = (
      points: readonly CurvePoint[],
      placeOf: (p: CurvePoint) => [number, number],
      away: readonly [number, number],
      [from, to]: readonly [number, number],
    ) => {
      const kinds = points.map((p) => {
        if (!Number.isFinite(p.v)) return undefined;
        const [a, b] = placeOf(p);
        if (holdsAt(...at(a, b)) === true) return "on";
        const beside = [-1, 1].some(
          (way) =>
            holdsAt(...at(a + way * away[0], b + way * away[1])) === true,
        );
        return beside ? "beside" : "none";
      });
      // Where a curve starts straight up, as the edge of x² + y² < 9 does at
      // −3, the region is beside it only from the next point on, which it's
      // drawn from all the same. And where a curve jumps, its value is another
      // curve's. The last point always goes with the run before it.
      if (kinds[0]) kinds[0] = kinds[1] ?? kinds[0];
      let run: CurvePoint[] = [];
      let kind: (typeof kinds)[number] = "none";
      const finish = () => {
        if (kind === "none") return;
        for (const part of within(run, from, to)) {
          const line = part.map((p) => at(...placeOf(p)));
          sides.push({ line, included: kind === "on" });
        }
      };
      for (const [i, point] of points.entries()) {
        // An end at a pole has nothing to test, so it's as the point beside it.
        const here = kinds[i] ?? kinds[i === 0 ? 1 : i - 1] ?? "none";
        if (i > 0 && here !== kind) {
          // Runs share the point where they meet.
          run.push(point);
          finish();
          run = [];
        }
        kind = here;
        run.push(point);
      }
      finish();
    };

    /**
     * Adds the parts of a band where the region is on its curve, or beside
     * it, which is tested at many places in each step.
     */
    const addBand = (
      points: readonly BandPoint[],
      f: (a: number) => number,
    ) => {
      let run: [RegionPoint, RegionPoint][] = [];
      const finish = () => {
        if (run.length > 1) bands.push(run);
        run = [];
      };
      const past = high - low;
      const near = (b: number) =>
        Math.min(Math.max(b, low - past), high + past);
      for (const [i, { t: a, low: least, high: most }] of points.entries()) {
        // Over a few steps, since one can miss some of where it goes.
        const first = Math.max(Math.min(i - 2, points.length - 6), 0);
        const from = points[first]!;
        const to = points[Math.min(first + 5, points.length - 1)]!;
        let [lowest, highest] = [Infinity, -Infinity];
        /** Values the region isn't beside, and where it's beside an end. */
        const left: number[] = [];
        let [lowestAt, highestAt] = [a, a];
        for (let k = 0; k < tries; k++) {
          const place = from.t + ((k + 0.5) / tries) * (to.t - from.t);
          const b = f(place);
          if (!Number.isFinite(b)) continue;
          const isBeside = [0, -1.5, 1.5].some(
            (way) => holdsAt(...at(place, b + way * wide)) === true,
          );
          if (!isBeside) {
            left.push(b);
            continue;
          }
          if (b < lowest) [lowest, lowestAt] = [b, place];
          if (b > highest) [highest, highestAt] = [b, place];
        }
        /** How far the region goes from `inside` toward `outside` of it. */
        const follow = (place: number, inside: number, outside: number) => {
          for (let n = 0; n < 12; n++) {
            const middle = (inside + outside) / 2;
            if (holdsAt(...at(place, middle)) === true) inside = middle;
            else outside = middle;
          }
          return inside;
        };
        if (lowest <= highest) {
          const below = left.filter((b) => b < lowest);
          const above = left.filter((b) => b > highest);
          lowest =
            below.length > 0
              ? follow(lowestAt, lowest, Math.max(...below))
              : least;
          highest =
            above.length > 0
              ? follow(highestAt, highest, Math.min(...above))
              : most;
        }
        if (lowest <= highest)
          run.push([at(a, near(lowest)), at(a, near(highest))]);
        else finish();
      }
      finish();
    };

    const ended: RegionPoint[][] = [];
    /** Where a boundary comes to a place that isn't on it. */
    const gaps: RegionPoint[] = [];
    /** Points of the region with no more of a boundary there. */
    const lone: RegionPoint[] = [];
    for (const [k, found] of sampled.entries()) {
      for (const band of found.bands) addBand(band, cuts[k]!);
      for (const piece of found.pieces) {
        const line = piece.filter((p) => !Number.isNaN(p.v));
        addSides(line, (p) => [p.t, p.v], [0, 1.5 * wide], [low, high]);
      }
      const places = (points: readonly CurvePoint[]) =>
        points.map((p) => at(p.t, p.v));
      gaps.push(...places(found.holes));
      // A point that's all there is of a boundary there stands apart.
      const isEnd = ({ t: a }: CurvePoint) =>
        found.pieces.some(
          (piece) =>
            piece.length > 1 && (piece[0]!.t === a || piece.at(-1)!.t === a),
        );
      ended.push(places(found.dots.filter(isEnd)));
      for (const p of places(found.dots.filter((dot) => !isEnd(dot)))) {
        const isPart = holdsAt(...p) === true;
        const isBeside = [0, 1].some((axis) =>
          [-1.5, 1.5].some((way) => {
            const near: [number, number] = [p[0], p[1]];
            near[axis]! += way * stepOf[axis]!;
            return holdsAt(...near) === true;
          }),
        );
        // One all around it doesn't show it.
        if (isPart !== isBeside) (isPart ? lone : holes).push(p);
      }
      for (const a of found.asymptotes) asymptotes.add(a);
    }
    // Two curves that end at one place, as the halves of a circle do, don't
    // stop there.
    const meets = (p: RegionPoint, q: RegionPoint) =>
      Math.abs(p[0] - q[0]) < stepOf[0]! && Math.abs(p[1] - q[1]) < stepOf[1]!;
    const ends = ended.flatMap((own, i) =>
      own.filter(
        (p) =>
          !ended.some((other, j) => i !== j && other.some((q) => meets(p, q))),
      ),
    );
    // Where one jumps, the region can have the end its curve doesn't: at 0,
    // y < {x if x > 0; 2 otherwise} has (0, 0) and not (0, 2).
    for (const p of distinct([...gaps, ...ends])) {
      if (!sides.some(({ line }) => line.some((q) => meets(p, q)))) continue;
      (holdsAt(...p) === true ? dots : holes).push(p);
    }

    dots.push(...distinct(lone));

    // What runs straight across. Beside a break, the region can come as near as
    // it likes without reaching it, so only just beside it counts.
    const places = linesBetween(low, high, wide / 2);
    for (const [values, near] of [
      [across, 1.5 * stepOf[along]!],
      [breaks, 1e-7 * (end - start)],
    ] as const) {
      for (const a of values) {
        if (a < start || a > end) continue;
        if (values === breaks && across.includes(a)) continue;
        const line = places.map((b) => ({ t: b, v: a }));
        addSides(line, (p) => [p.v, p.t], [near, 0], [-Infinity, Infinity]);
      }
    }
    return {
      positions: new Float64Array(positions),
      triangles: new Uint32Array(triangles),
      sides,
      bands,
      areas: [],
      holes: distinct(holes),
      dots,
      asymptotes: [...asymptotes].map((a) => ({ variable: t, at: a })),
    };
  };
}

/** A sampler of an equation's curve, by where its two sides are equal. */
function tracedEquation(
  equation: Relation,
  scope: Scope,
  variables: readonly [string, string],
  field: Field = differenceField(equation, (side) =>
    compileFloatOf(side, scope, variables),
  ),
): Sampler {
  const place = [0, 0];
  const difference = (u: number, v: number) => {
    place[0] = u;
    place[1] = v;
    return field(place);
  };
  return (ranges, steps, grain) => {
    const [us, vs] = [0, 1].map((i) =>
      linesBetween(ranges[i]![0], ranges[i]![1], steps[i]!),
    ) as [number[], number[]];
    const { lines, points, areas } = traceZeros(difference, us, vs);
    return {
      ...empty,
      sides: lines.map((line) => ({ line, included: true })),
      areas,
      ...(grain &&
        areas.length > 0 && { grain: grainOf(difference, areas, grain) }),
      dots: points,
    };
  };
}

/** The parts of a curve through `points` with values from `low` to `high`. */
function within(
  points: readonly CurvePoint[],
  low: number,
  high: number,
): CurvePoint[][] {
  const parts: CurvePoint[][] = [];
  let part: CurvePoint[] | undefined;
  // An end at a pole is far past the range, straight up or down.
  const far = 1e6 * (high - low);
  const placed = points.map(({ t, v }) => ({
    t,
    v: Number.isFinite(v) ? v : Math.sign(v) * far,
  }));
  for (let i = 0; i + 1 < placed.length; i++) {
    const [a, b] = [placed[i]!, placed[i + 1]!];
    let [from, to] = [0, 1];
    if (a.v !== b.v) {
      const [atLow, atHigh] = [low, high].map(
        (end) => (end - a.v) / (b.v - a.v),
      ) as [number, number];
      from = Math.max(from, Math.min(atLow, atHigh));
      to = Math.min(to, Math.max(atLow, atHigh));
    } else if (a.v < low || a.v > high) to = -1;
    if (from >= to) {
      part = undefined;
      continue;
    }
    const between = (k: number): CurvePoint =>
      k === 0
        ? a
        : k === 1
          ? b
          : { t: a.t + k * (b.t - a.t), v: a.v + k * (b.v - a.v) };
    if (!part || from > 0) parts.push((part = [between(from)]));
    part.push(between(to));
    if (to < 1) part = undefined;
  }
  return parts;
}

type Three = readonly [number, number, number];

/** One number for the edge between two points, whichever is first. */
const edgeKey = (p: number, q: number) =>
  Math.min(p, q) * 2 ** 26 + Math.max(p, q);

/** A sampler of a region by cutting triangles, for any condition. */
function sampledRegion(
  condition: Node,
  dense: readonly Condition[] | undefined,
  scope: Scope,
  variables: readonly [string, string],
): Sampler {
  const compile = (node: Node) => compileFloatOf(node, scope, variables);
  const bounds: Bound[] = boundsOf(condition, compile);
  // Where it's only dense is left out, but isn't a side.
  const shown = bounds.length;
  if (dense) {
    const denseAt = boundsOf(and(...dense), compile);
    bounds.push({
      field: (place) => {
        const values = denseAt.map(({ field }) => field(place));
        return values.some(Number.isNaN) ? 1 : -Math.min(...values);
      },
      included: false,
    });
  }
  return (ranges, steps, grain) => {
    const [us, vs] = [0, 1].map((i) =>
      linesBetween(ranges[i]![0], ranges[i]![1], steps[i]!),
    ) as [number[], number[]];
    return sampleTriangles(bounds, shown, us, vs, grain);
  };
}

/** Samples the region all of `bounds` hold in, on the grid at `us` and `vs`. */
function sampleTriangles(
  bounds: readonly Bound[],
  shown: number,
  us: readonly number[],
  vs: readonly number[],
  grain?: GrainOptions,
): RegionSample {
  const [nu, nv] = [us.length, vs.length];
  const count = bounds.length;
  const place = [0, 0];
  const valueAt = (b: number, u: number, v: number) => {
    place[0] = u;
    place[1] = v;
    return bounds[b]!.field(place);
  };
  // Right on a boundary, or where there's no value, a point beside it decides,
  // so that a hole with no width doesn't cut the region in two.
  const [nudgeU, nudgeV] = [
    ((us.at(-1)! - us[0]!) / nu) * 3.1e-7,
    ((vs.at(-1)! - vs[0]!) / nv) * 4.3e-7,
  ];
  const holdsAt = (b: number, u: number, v: number) => {
    const value = valueAt(b, u, v);
    if (Number.isFinite(value) && value !== 0) return value > 0;
    return valueAt(b, u + nudgeU, v + nudgeV) > 0;
  };

  const held = bounds.map((_, b) => {
    const found = new Uint8Array(nu * nv);
    let g = 0;
    for (const u of us) {
      for (const v of vs) found[g++] = holdsAt(b, u, v) ? 1 : 0;
    }
    return found;
  });
  // Where a bound's lines are too close together to follow, they're filled.
  const crowded = bounds.slice(0, shown).map((_bound, b) => {
    const values = new Float64Array(nu * nv);
    let g = 0;
    for (const u of us) for (const v of vs) values[g++] = valueAt(b, u, v);
    return crowdedCells(
      (u, v) => valueAt(b, u, v),
      us,
      vs,
      values,
      0,
      // Only where it bounds the region.
      (u, v) =>
        bounds.every((_other, other) => other === b || holdsAt(other, u, v)),
    );
  });

  // The points used: some of the grid's, and those found on boundaries.
  const points: number[] = [];
  const pointHeld: boolean[] = [];
  /** The points where a side of a relation jumps, as at a pole. */
  const jumps = new Set<number>();
  const ofGrid = new Int32Array(nu * nv).fill(-1);
  const gridPoint = (i: number, j: number) => {
    const g = i * nv + j;
    if (ofGrid[g]! < 0) {
      ofGrid[g] = points.length / 2;
      points.push(us[i]!, vs[j]!);
      for (const each of held) pointHeld.push(each[g] === 1);
    }
    return ofGrid[g]!;
  };

  // Triangles that share an edge cut it at the same point.
  const cuts = bounds.map(() => new Map<number, number>());
  /** The point where bound `b` stops holding, from `p`, where it does, to `q`. */
  const crossing = (b: number, p: number, q: number): number => {
    const key = edgeKey(p, q);
    const known = cuts[b]!.get(key);
    if (known !== undefined) return known;
    const between = (axis: number, t: number) => {
      const [from, to] = [points[2 * p + axis]!, points[2 * q + axis]!];
      return t === 1 ? to : from + t * (to - from);
    };
    const along = (t: number) => valueAt(b, between(0, t), between(1, t));
    const [atP, atQ] = [along(0), along(1)];
    const [t, past] = !(atP > 0)
      ? [0, 0]
      : atQ === 0
        ? [1, 1]
        : signChange(along, 1e-7);
    const [u, v] = [between(0, t), between(1, t)];
    const added = points.length / 2;
    points.push(u, v);
    // Near a real 0 the values are too, on both sides of it.
    const least = Math.min(Math.abs(along(t)), Math.abs(along(past)));
    const most = Math.max(Math.abs(atP), Math.abs(atQ));
    if (most === Infinity || least > 1e-3 * most) jumps.add(added);
    for (let other = 0; other < count; other++) {
      pointHeld.push(other === b || holdsAt(other, u, v));
    }
    cuts[b]!.set(key, added);
    return added;
  };

  const triangles: number[] = [];
  /** Each side's edges, from a point to the next, by bound. */
  const edges = bounds.map((): [number, number][] => []);

  /** The cell being cut. */
  let cell = 0;
  /**
   * Cuts a triangle by each bound from `b` on, and adds what's left. `on` is the
   * bound each edge is along, from each corner to the next, or −1.
   */
  const cut = (corners: Three, on: Three, b: number) => {
    if (b === count) {
      triangles.push(...corners);
      for (let i = 0; i < 3; i++) {
        if (on[i]! < 0 || on[i]! >= shown || crowded[on[i]!]?.cells[cell]) {
          continue;
        }
        edges[on[i]!]!.push([corners[i]!, corners[(i + 1) % 3]!]);
      }
      return;
    }
    const keeps = corners.map((p) => pointHeld[p * count + b]!);
    const kept = keeps.filter(Boolean).length;
    if (kept === 0) return;
    if (kept === 3) return cut(corners, on, b + 1);
    // Turned so that the corner that's alone is first.
    const alone = keeps.indexOf(kept === 1);
    const [p, q, r] = [0, 1, 2].map((i) => corners[(alone + i) % 3]!) as [
      number,
      number,
      number,
    ];
    const [pq, qr, rp] = [0, 1, 2].map((i) => on[(alone + i) % 3]!) as [
      number,
      number,
      number,
    ];
    if (kept === 1) {
      const [toQ, toR] = [crossing(b, p, q), crossing(b, p, r)];
      return cut([p, toQ, toR], [pq, b, rp], b + 1);
    }
    const [fromQ, fromR] = [crossing(b, q, p), crossing(b, r, p)];
    cut([fromQ, q, r], [pq, qr, -1], b + 1);
    cut([fromQ, r, fromR], [-1, rp, b], b + 1);
  };

  for (let i = 0; i + 1 < nu; i++) {
    /** Where the cells the region fills began, in a row of them. */
    let since = -1;
    const fill = (to: number) => {
      if (since < 0) return;
      const [a, b] = [gridPoint(i, since), gridPoint(i + 1, since)];
      const [c, d] = [gridPoint(i + 1, to), gridPoint(i, to)];
      triangles.push(a, b, c, a, c, d);
      since = -1;
    };
    for (let j = 0; j + 1 < nv; j++) {
      const g = i * nv + j;
      let whole = true;
      let none = false;
      for (const each of held) {
        const sum = each[g]! + each[g + 1]! + each[g + nv]! + each[g + nv + 1]!;
        if (sum === 0) none = true;
        else if (sum < 4) whole = false;
      }
      if (!none && whole) {
        if (since < 0) since = j;
        continue;
      }
      fill(j);
      if (none) continue;
      // What's under the filled lines doesn't show.
      if (count === 1 && crowded[0]?.cells[g] === 2) {
        since = j;
        fill(j + 1);
        continue;
      }
      cell = g;
      const [a, b] = [gridPoint(i, j), gridPoint(i + 1, j)];
      const [c, d] = [gridPoint(i + 1, j + 1), gridPoint(i, j + 1)];
      cut([a, b, c], [-1, -1, -1], 0);
      cut([a, c, d], [-1, -1, -1], 0);
    }
    fill(nv - 1);
  }

  const sides = edges.flatMap((own, b) => {
    const { included } = bounds[b]!;
    // Where a side is a pole or a jump, the relation isn't an equation on it.
    const jumped = ([p, q]: [number, number]) => jumps.has(p) && jumps.has(q);
    return [
      ...linesOf(own.filter((edge) => !jumped(edge))).map((line) => ({
        line,
        included,
      })),
      ...linesOf(own.filter(jumped)).map((line) => ({ line, included: false })),
    ];
  });
  const placeOf = (p: number): RegionPoint => [
    points[2 * p]!,
    points[2 * p + 1]!,
  ];
  return {
    ...empty,
    positions: new Float64Array(points),
    triangles: new Uint32Array(triangles),
    areas: crowded.flatMap((each) => each?.areas ?? []),
    ...(grain && {
      grain: joinedGrain(
        crowded.flatMap((each, b) =>
          each && each.areas.length > 0
            ? [grainOf((u, v) => valueAt(b, u, v), each.areas, grain)]
            : [],
        ),
      ),
    }),
    sides: sides.flatMap(({ line, included }) => {
      // Cuts right at a corner of the grid are all at the same place.
      const placed = line
        .map(placeOf)
        .filter(
          ([u, v], i, all) =>
            i === 0 || u !== all[i - 1]![0] || v !== all[i - 1]![1],
        );
      return placed.length > 1 ? [{ line: placed, included }] : [];
    }),
  };
}

/** Edges joined end to end into lines, each as long as it can be. */
function linesOf(edges: readonly (readonly [number, number])[]): number[][] {
  const next = new Map(edges);
  const entered = new Set(edges.map(([, to]) => to));
  const lines: number[][] = [];
  const follow = (start: number) => {
    const line = [start];
    for (let at = start; next.has(at);) {
      const to = next.get(at)!;
      next.delete(at);
      line.push(to);
      at = to;
    }
    if (line.length > 1) lines.push(line);
  };
  // Lines with ends first, and then what's left goes around.
  for (const [from] of edges) if (!entered.has(from)) follow(from);
  for (const [from] of edges) follow(from);
  return lines;
}
