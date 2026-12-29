import {
  and,
  not,
  type Condition,
  type Node,
  type Relation,
  type RelationOperator,
} from "@bamboo-math/structs";
import {
  boundsOf,
  differenceField,
  isEquation,
  type Bound,
  type Field,
} from "./bounds.js";
import { denseBranches } from "./dense.js";
import { compileFlat, valuesOn, type Flat } from "./flat.js";
import { compileFloatOf } from "./float.js";
import { compileLevels, type Leveled } from "./level.js";
import { splitLinks, type Links } from "./links.js";
import { loneZeros } from "./lone.js";
import type { Scope } from "./scope.js";
import {
  linesBetween,
  signChange,
  type FilledSpace,
  type SurfaceStep,
} from "./surface.js";
import {
  boxTetrahedra,
  dot,
  edgeKey,
  faceNormal,
  prismTetrahedra,
  unit,
  type Four,
  type Three,
} from "./tetrahedra.js";
import { offCenter, traceSurface } from "./traceSurface.js";
import { cellAt, findWaves, through, type Waves } from "./waves.js";

// Sampling the solid where a condition in three variables holds, for a graph.
// Space is cut into boxes and each box into six tetrahedra, and each
// tetrahedron the boundary passes through is cut along it, by one relation
// after another. What's left of the tetrahedra fills the solid, so their
// outer faces enclose it with no gaps. The boundary is found by where a
// relation starts to fail, by bisection, and never solved for.

/** One side of a solid, from {@link compileSolid}: where one of its relations is about to fail. */
export interface SolidSide {
  /**
   * Three vertices for each triangle, by number,
   * counterclockwise seen from outside the solid.
   */
  readonly triangles: Uint32Array;
  /**
   * Whether the side is part of the solid, as it is for
   * `z ≥ xy` and isn't for `z > xy`.
   */
  readonly included: boolean;
}

/**
 * A solid sampled inside a box, ready to draw, from
 * the function {@link compileSolid} returns. The triangles of its `sides` and
 * `ends` together enclose it, with no gaps.
 */
export interface SolidSample {
  /** Three numbers for each vertex: the values of the variables, in order. */
  readonly positions: Float64Array;
  /**
   * Three numbers for each vertex, in the same order as
   * its position: the unit vector at right angles to the solid's side,
   * pointing out of it.
   */
  readonly normals: Float32Array;
  /** The solid's own sides, one for each relation that bounds it. */
  readonly sides: readonly SolidSide[];
  /**
   * The triangles where the box cuts the solid off,
   * though the solid itself goes on. They're numbered as a side's are.
   */
  readonly ends: Uint32Array;
  /**
   * For an equation, the space its surface goes all through where it goes back
   * and forth too fast for the grid to follow, as that of `sin(1000xyz) = 0`
   * does, if it does anywhere, or that it holds all through, as `|x| = x` does
   * where x ≥ 0. The sides leave it out. It's cut off by the box.
   */
  readonly filled?: FilledSpace;
  /**
   * Surfaces with nothing between them: those left out of the solid, as `z ≠ x`
   * leaves out a plane, which aren't included, and those that are all there
   * is of it, as of `(x − z)² ≤ 0`, which are.
   */
  readonly sheets: readonly SolidSide[];
  /**
   * Lines that are part of it, three numbers for each place along one: where
   * two equations both hold, as `x = y = z` does, or all there is of
   * `x² + z² ≤ 0`.
   */
  readonly lines: readonly Float64Array[];
  /** Points that are part of it, three numbers for each. */
  readonly points: Float64Array;
}

/** The corners of the face across from each corner, in order from outside. */
const faces: readonly Three[] = [
  [1, 2, 3],
  [0, 3, 2],
  [0, 1, 3],
  [0, 2, 1],
];

/**
 * What each face of a tetrahedron is: inside the solid (0), one of the box's
 * six ends (1 to 6), or one of the solid's sides (7 on).
 */
const inside = 0;
const firstSide = 7;

/** The end each face of a box's tetrahedra is on, if the box is beside it. */
const boxEnds = boxTetrahedra.map((corners) =>
  faces.map((face) => {
    const [a, b, c] = face.map((i) => corners[i]!) as [number, number, number];
    for (let axis = 0; axis < 3; axis++) {
      const bits = [a, b, c].map((corner) => (corner >> axis) & 1);
      if (bits.every((bit) => bit === bits[0])) return 1 + 2 * axis + bits[0]!;
    }
    return inside;
  }),
);

/**
 * Prepares the solid where `condition` holds, in three
 * `variables`, for drawing, and returns a function that samples it inside a
 * box. Calling that function with `(ranges, step)` gives triangles that
 * enclose the solid, from samples at every multiple of `step` in each
 * variable's range, and at both ends.
 *
 * The solid is closed: where the box cuts it off, `ends` covers the cut. So
 * what's drawn can be filled, and not only a shell. Any line through it
 * goes in as many times as it comes out.
 *
 * The condition can be an inequality, a chain such as `0 < z < xy`, a system,
 * or any of these combined with `and`, `or` and `not`. Nothing has to be
 * solved for, so `sin(xyz) > 0` will do. Each relation that has to hold gives
 * a side of its own, and sides meet in sharp edges. Edges inside an `or` or a
 * `not` are rounded off to the size of a step.
 *
 * The solid ends where a side of a relation has no value, as
 * `z < √(1 − x² − y²)` does around a cylinder, and where one jumps past the
 * other at a pole.
 *
 * An equation holds only on a surface, so it encloses nothing: the surface is
 * given as its one side, facing where the left of the equation is greater, with
 * no `ends`. So `x³ + y³ + z³ = 3xyz + z` can be drawn, which can't be solved
 * for any of its variables. Points and lines that stand apart from any surface,
 * as all there is of `|x| + |z| = 0`, are in `points` and `lines`.
 *
 * An equation with other relations, as in `z = xy < 3`, gives its surface only
 * where they hold. Two equations, as in `x = y = z`, give the lines where they
 * meet, and three give points.
 *
 * Where a side goes back and forth too fast for the grid to follow, as that of
 * `z < sin(1000xy)` does, the solid is filled as far as it goes. An equation's
 * surface there is given as `filled`, the space it goes all through.
 *
 * Solutions that are only dense, as those of `y < x^x` are where `x < 0`, fill
 * nothing and aren't part of the solid: {@link compileDenseSolid} samples those.
 *
 * For a grid that's finer in some places than others, `step` can instead list
 * the places to sample at along each variable, as `{ x: […], y: […], z: […] }`.
 * The boundary is found where it passes between two neighboring samples, so
 * anything narrower than the grid can be missed.
 *
 * @example
 * ```ts
 * import { compileSolid } from "@bamboo-math/compute";
 * import { gt, multiply } from "@bamboo-math/structs";
 *
 * const sample = compileSolid(gt("z", multiply("x", "y")), {}, ["x", "y", "z"]);
 * const { positions, sides, ends } = sample(
 *   { x: [-5, 5], y: [-5, 5], z: [-5, 5] },
 *   0.25,
 * );
 * // sides → one, along z = xy, that isn't included
 * ```
 */
export function compileSolid(
  condition: Node,
  scope: Scope,
  variables: readonly [string, string, string],
): (
  ranges: Readonly<Record<string, readonly [number, number]>>,
  step: SurfaceStep,
) => SolidSample {
  // The variables are what the function is given, whatever the scope says.
  const outer = Object.fromEntries(
    Object.entries(scope).filter(([name]) => !variables.includes(name)),
  );
  const linesFor = (
    ranges: Readonly<Record<string, readonly [number, number]>>,
    step: SurfaceStep,
  ) =>
    variables.map((name) => {
      const range = ranges[name];
      const places = typeof step === "number" ? step : step[name];
      if (!range || places === undefined) {
        throw new TypeError(`The solid needs a range and step for ${name}.`);
      }
      return linesBetween(range[0], range[1], places);
    }) as [number[], number[], number[]];
  const links = splitLinks(condition, outer, variables);
  if (links === "never") return () => empty;
  const calm = calmSolid(condition, links, outer, variables);
  const levelsOn =
    links &&
    links.equations.length + links.exclusions.length > 0 &&
    compileLevels(links, outer, variables);
  return (ranges, step) => {
    const lines = linesFor(ranges, step);
    const leveled = levelsOn && levelsOn(lines);
    return leveled
      ? leveledSolid(leveled, outer, variables, lines)
      : calm(lines);
  };
}

/** Samples a condition with a relation that's equal all through some space. */
function leveledSolid(
  { links, level }: Leveled,
  scope: Scope,
  variables: readonly [string, string, string],
  lines: Lines,
): SolidSample {
  if (links.equations.length > 0) {
    const flat = compileFlat(links, scope, variables)(lines);
    return withFlat(empty, [{ flat, as: "side" }]);
  }
  const { exclusions, inequalities } = links;
  const bounds = boundsOf(and(...inequalities), (node) =>
    compileFloatOf(node, scope, variables),
  );
  const solid = sampleBox(
    bounds.map((bound) => ({ ...bound, values: valuesOn(bound.field, lines) })),
    lines,
  );
  const fills = level.some(({ link }) => link.operators[0] === "eq");
  // Surfaces of its own elsewhere, as (|x| − x)(x + y) = 0 has.
  const surfaces = level.map(({ link, rest }) => {
    const equation: Relation = { ...link, operators: ["eq"] };
    const others = inequalities.filter((each) => each !== link);
    const flat = compileFlat(
      { equations: [equation], exclusions, inequalities: others },
      scope,
      variables,
      rest,
    )(lines);
    const as = link.operators[0] !== "eq" ? "open" : "side";
    return { flat, as } as const;
  });
  const left = exclusions.map((link) => {
    const equation: Relation = { ...link, operators: ["eq"] };
    const flat = compileFlat(
      { equations: [equation], exclusions: [], inequalities },
      scope,
      variables,
    )(lines);
    return { flat, as: "open" } as const;
  });
  // An equation's sides are surfaces, with what it fills between them.
  const sample = fills
    ? {
        ...solid,
        sides: solid.sides.filter(({ included }) => included),
        ends: new Uint32Array(),
        filled: allOf(solid),
      }
    : solid;
  return withFlat(sample, [...surfaces, ...left]);
}

/** Prepares a solid with no relation equal all through some space. */
function calmSolid(
  condition: Node,
  links: Links | undefined,
  outer: Scope,
  variables: readonly [string, string, string],
): (lines: Lines) => SolidSample {
  if (links && links.equations.length > 0 && !isEquation(condition)) {
    const flat = compileFlat(links, outer, variables);
    return (lines) => withFlat(empty, [{ flat: flat(lines), as: "side" }]);
  }
  if (isEquation(condition)) {
    const difference = differenceField(condition, (node) =>
      compileFloatOf(node, outer, variables),
    );
    return (grid) => {
      const lines = grid.map(offCenter) as unknown as Lines;
      const values = valuesOn(difference, lines);
      const waves = findWaves(difference, lines, values, true);
      const traced = traceSurface(difference, lines, values, waves?.cells);
      const { positions, normals, triangles } = traced;
      const lone = waves
        ? { points: [], lines: [] }
        : loneZeros(difference, lines, values, positions);
      return {
        positions,
        normals,
        sides: triangles.length > 0 ? [{ triangles, included: true }] : [],
        ends: new Uint32Array(),
        sheets: [],
        lines: lone.lines.map((line) => new Float64Array(line.flat())),
        points: new Float64Array(lone.points.flat()),
        ...(waves && { filled: filledBy(waves, lines) }),
      };
    };
  }
  const found = denseBranches(condition, outer, variables);
  const dense = found && "branches" in found ? found.where : undefined;
  // Sampled, it would seem to be there at whole numbers, which are on the grid.
  // What `≠` leaves out has no volume, so it's found on its own.
  const solid = links?.exclusions.length
    ? and(...links.inequalities)
    : condition;
  const filled = dense ? and(solid as Condition, not(and(...dense))) : solid;
  const exclusions = (links?.exclusions ?? []).map((link) =>
    compileFlat(
      {
        equations: [{ ...link, operators: ["eq"] }],
        exclusions: [],
        inequalities: links!.inequalities,
      },
      outer,
      variables,
    ),
  );
  /** Where each inequality with one of `operators` comes to be equal. */
  const equalFor = (...operators: RelationOperator[]) =>
    (dense ? [] : (links?.inequalities ?? [])).flatMap((link, i) =>
      operators.includes(link.operators[0]!)
        ? compileFlat(
            {
              equations: [{ ...link, operators: ["eq"] }],
              exclusions: links!.exclusions,
              inequalities: links!.inequalities.filter((_, k) => k !== i),
            },
            outer,
            variables,
          )
        : [],
    );
  // With no volume at all, that's all there is of it.
  const equal = equalFor("le", "ge");
  // And with no sides, all it leaves out, as (x − y)² > 0 does a plane.
  const unequal = equalFor("lt", "gt");
  const bounds = boundsOf(filled, (node) =>
    compileFloatOf(node, outer, variables),
  );
  return (lines) => {
    const sample = sampleBox(
      bounds.map((bound) => calmed(bound, lines)),
      lines,
    );
    if (dense?.length === 0) return sample;
    if (sample.sides.length === 0 && sample.ends.length === 0) {
      return withFlat(
        sample,
        equal.map((flat) => ({ flat: flat(lines), as: "closed" })),
      );
    }
    const left = [...exclusions, ...(sample.sides.length === 0 ? unequal : [])];
    return withFlat(
      sample,
      left.map((flat) => ({ flat: flat(lines), as: "open" })),
    );
  };
}

const empty: SolidSample = {
  positions: new Float64Array(),
  normals: new Float32Array(),
  sides: [],
  ends: new Uint32Array(),
  sheets: [],
  lines: [],
  points: new Float64Array(),
};

/**
 * `sample` with what else there is that has no volume: an equation's surface,
 * as its side, or sheets that are part of the solid (`closed`) or left out of
 * it (`open`), whose lines and points can't be seen.
 */
function withFlat(
  sample: SolidSample,
  found: readonly { flat: Flat; as: "side" | "closed" | "open" }[],
): SolidSample {
  const positions = [...sample.positions];
  const normals = [...sample.normals];
  const sides = [...sample.sides];
  const sheets = [...sample.sheets];
  const kept = found.filter(({ as }) => as !== "open");
  for (const { flat, as } of found) {
    const first = positions.length / 3;
    for (const t of flat.positions) positions.push(t);
    for (const t of flat.normals) normals.push(t);
    if (flat.triangles.length === 0) continue;
    const triangles = Uint32Array.from(flat.triangles, (p) => first + p);
    (as === "side" ? sides : sheets).push({
      triangles,
      included: as !== "open",
    });
  }
  return {
    ...sample,
    positions: new Float64Array(positions),
    normals: new Float32Array(normals),
    sides,
    sheets,
    lines: kept.flatMap(({ flat }) =>
      flat.lines.map((line) => new Float64Array(line.flat())),
    ),
    points: new Float64Array(kept.flatMap(({ flat }) => flat.points.flat())),
  };
}

type Lines = readonly [number[], number[], number[]];

/**
 * `bound`, but where it's met and failed too fast for the grid to follow, met
 * wherever it is anywhere nearby. So the solid is filled as far as it goes.
 */
function calmed(bound: Bound, lines: Lines): SampledBound {
  const { field, included } = bound;
  const values = valuesOn(field, lines);
  const waves = findWaves(field, lines, values, true);
  if (!waves) return { ...bound, values };
  const { cells, low, high } = waves;
  const parts = high.map((h, g) => h / (h - low[g]!));
  const most = through(lines, parts);
  const [, ys, zs] = lines;
  const besides = [0, 1].flatMap((i) =>
    [0, 1].flatMap((j) =>
      [0, 1].map((k) => (i * ys.length + j) * zs.length + k),
    ),
  );
  return {
    included,
    field: (at) => {
      const value = cells[cellAt(lines, at)] ? most(at) : NaN;
      return Number.isNaN(value) ? field(at) : value;
    },
    values: values.map((value, g) =>
      Number.isNaN(parts[g]!) || besides.some((by) => cells[g - by] !== 1)
        ? value
        : parts[g]!,
    ),
  };
}

/**
 * The space a surface goes all through, where the waves of its equation's
 * difference pass 0.
 */
function filledBy({ low, high }: Waves, lines: Lines): FilledSpace {
  // How far inside it a place is: the part of the waves on the shorter side
  // of 0, up to a half.
  const values = high.map((h, g) => {
    const part = Math.min(h, -low[g]!) / (h - low[g]!);
    return Number.isNaN(part) ? -0.5 : part;
  });
  const bound = { field: through(lines, values), included: true, values };
  return allOf(sampleBox([bound], lines));
}

/** A solid as the space inside it. */
const allOf = ({
  positions,
  normals,
  sides,
  ends,
}: SolidSample): FilledSpace => ({
  positions,
  normals,
  triangles: Uint32Array.from([
    ...sides.flatMap((side) => [...side.triangles]),
    ...ends,
  ]),
});

/** A bound, with its values at every point of a grid. */
interface SampledBound extends Bound {
  readonly values: Float64Array;
}

/** Samples the solid all of `bounds` hold in, on the grid at `lines`. */
function sampleBox(bounds: readonly SampledBound[], lines: Lines): SolidSample {
  const [xs, ys, zs] = lines;
  const [nx, ny, nz] = [xs.length, ys.length, zs.length];
  const smallest = Math.min(
    ...lines.map((line) =>
      line.reduce(
        (least, t, i) => (i > 0 ? Math.min(least, t - line[i - 1]!) : least),
        Infinity,
      ),
    ),
  );

  const place = [0, 0, 0];
  const valueAt = (field: Field, x: number, y: number, z: number) => {
    place[0] = x;
    place[1] = y;
    place[2] = z;
    return field(place);
  };
  /**
   * Whether `field` is over 0 at a point. Right on a boundary, or where there's
   * no value, a point beside it decides, so that a hole with no width, as
   * x²/x has at 0, doesn't cut the solid in two.
   */
  const nudge = [3.1e-7, 4.3e-7, 5.9e-7].map((part) => part * smallest);
  const holdsAt = (field: Field, x: number, y: number, z: number) => {
    const value = valueAt(field, x, y, z);
    if (Number.isFinite(value) && value !== 0) return value > 0;
    return valueAt(field, x + nudge[0]!, y + nudge[1]!, z + nudge[2]!) > 0;
  };

  const held = bounds.map(({ field, values }) => {
    const found = new Uint8Array(nx * ny * nz);
    let g = 0;
    for (const x of xs) {
      for (const y of ys) {
        for (const z of zs) {
          const value = values[g]!;
          const isClear = Number.isFinite(value) && value !== 0;
          found[g++] = (isClear ? value > 0 : holdsAt(field, x, y, z)) ? 1 : 0;
        }
      }
    }
    return found;
  });

  // The points used: some of the grid's, and those found on boundaries.
  const points: number[] = [];
  /** For each point and bound, whether it holds there. */
  const pointHeld: boolean[] = [];
  const ofGrid = new Int32Array(nx * ny * nz).fill(-1);
  const count = bounds.length;
  const gridPoint = (i: number, j: number, k: number): number => {
    const g = (i * ny + j) * nz + k;
    if (ofGrid[g]! < 0) {
      ofGrid[g] = points.length / 3;
      points.push(xs[i]!, ys[j]!, zs[k]!);
      for (const each of held) pointHeld.push(each[g] === 1);
    }
    return ofGrid[g]!;
  };

  // Tetrahedra that share an edge cut it at the same point.
  const cuts = bounds.map(() => new Map<number, number>());
  /** The point where bound `b` stops holding, from `p`, where it does, to `q`. */
  const crossing = (b: number, p: number, q: number): number => {
    const key = edgeKey(p, q);
    const known = cuts[b]!.get(key);
    if (known !== undefined) return known;
    const { field } = bounds[b]!;
    const between = (axis: number, t: number) => {
      const [from, to] = [points[3 * p + axis]!, points[3 * q + axis]!];
      return t === 1 ? to : from + t * (to - from);
    };
    const along = (t: number) =>
      valueAt(field, between(0, t), between(1, t), between(2, t));
    const [atP, atQ] = [along(0), along(1)];
    const t = !(atP > 0) ? 0 : atQ === 0 ? 1 : signChange(along, 1e-7)[0];
    const [x, y, z] = [between(0, t), between(1, t), between(2, t)];
    const added = points.length / 3;
    points.push(x, y, z);
    for (const [other, { field: otherField }] of bounds.entries()) {
      pointHeld.push(other === b || holdsAt(otherField, x, y, z));
    }
    cuts[b]!.set(key, added);
    return added;
  };

  // The triangles found, by what they're part of: three points for each.
  const found: number[][] = Array.from({ length: firstSide + count }, () => []);

  /**
   * Cuts a tetrahedron by each bound from `b` on, and notes the faces of what's
   * left that are on the outside. `kinds` is what each face is part of.
   */
  const cut = (corners: Four, kinds: Four, b: number) => {
    if (b === count) {
      for (const [f, kind] of kinds.entries()) {
        if (kind === inside) continue;
        const [i, j, k] = faces[f]!;
        found[kind]!.push(corners[i]!, corners[j]!, corners[k]!);
      }
      return;
    }
    const kept: number[] = [];
    const lost: number[] = [];
    for (let i = 0; i < 4; i++) {
      (pointHeld[corners[i]! * count + b] ? kept : lost).push(i);
    }
    if (kept.length === 0) return;
    if (lost.length === 0) return cut(corners, kinds, b + 1);
    // Put the corners kept first, still in an order with positive volume.
    const order = [...kept, ...lost];
    let swaps = 0;
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) if (order[i]! > order[j]!) swaps++;
    }
    if (swaps % 2 === 1) {
      const at = lost.length > 1 ? 2 : 0;
      [order[at], order[at + 1]] = [order[at + 1]!, order[at]!];
    }

    /** The faces each corner of what's left is on, as bits. */
    const onFaces = new Map<number, number>();
    const added = new Set<number>();
    const corner = (i: number) => {
      const p = corners[order[i]!]!;
      onFaces.set(p, 15 & ~(1 << order[i]!));
      return p;
    };
    const cutPoint = (i: number, j: number) => {
      const p = crossing(b, corners[order[i]!]!, corners[order[j]!]!);
      onFaces.set(p, 15 & ~(1 << order[i]!) & ~(1 << order[j]!));
      added.add(p);
      return p;
    };
    const parts: Four[] =
      kept.length === 1
        ? [[corner(0), cutPoint(0, 1), cutPoint(0, 2), cutPoint(0, 3)]]
        : kept.length === 2
          ? prismTetrahedra(
              [corner(0), cutPoint(0, 2), cutPoint(0, 3)],
              [corner(1), cutPoint(1, 2), cutPoint(1, 3)],
            )
          : prismTetrahedra(
              [corner(0), corner(1), corner(2)],
              [cutPoint(0, 3), cutPoint(1, 3), cutPoint(2, 3)],
            );
    for (const part of parts) {
      const partKinds = faces.map((face) => {
        const shared = face.reduce(
          (all, i) => all & onFaces.get(part[i]!)!,
          15,
        );
        // Part of a face there was before, or else of the cut, or inside.
        if (shared !== 0) return kinds[31 - Math.clz32(shared)]!;
        return face.every((i) => added.has(part[i]!)) ? firstSide + b : inside;
      }) as unknown as Four;
      cut(part, partKinds, b + 1);
    }
  };

  const box = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i + 1 < nx; i++) {
    for (let j = 0; j + 1 < ny; j++) {
      const atSide = i === 0 || i + 2 === nx || j === 0 || j + 2 === ny;
      const column = (i * ny + j) * nz;
      for (let k = 0; k + 1 < nz; k++) {
        const g = column + k;
        let whole = true;
        let none = false;
        for (const each of held) {
          const sum =
            each[g]! +
            each[g + 1]! +
            each[g + nz]! +
            each[g + nz + 1]! +
            each[g + ny * nz]! +
            each[g + ny * nz + 1]! +
            each[g + (ny + 1) * nz]! +
            each[g + (ny + 1) * nz + 1]!;
          if (sum === 0) none = true;
          else if (sum < 8) whole = false;
        }
        const atEnd = atSide || k === 0 || k + 2 === nz;
        if (none || (whole && !atEnd)) continue;
        for (let c = 0; c < 8; c++) {
          box[c] = gridPoint(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2));
        }
        // Which ends this box is beside.
        const beside = [
          false,
          i === 0,
          i + 2 === nx,
          j === 0,
          j + 2 === ny,
          k === 0,
          k + 2 === nz,
        ];
        for (const [t, corners] of boxTetrahedra.entries()) {
          cut(
            corners.map((c) => box[c]!) as unknown as Four,
            boxEnds[t]!.map((end) =>
              beside[end] ? end : inside,
            ) as unknown as Four,
            0,
          );
        }
      }
    }
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const addVertex = (p: number, normal: Three) => {
    positions.push(points[3 * p]!, points[3 * p + 1]!, points[3 * p + 2]!);
    normals.push(...normal);
    return positions.length / 3 - 1;
  };
  /**
   * The direction out of a bound at a point, where it changes smoothly, or
   * "off" where the solid ends for want of a value, away from the bound.
   */
  const outward = (field: Field, p: number): Three | "off" | undefined => {
    const at: Three = [points[3 * p]!, points[3 * p + 1]!, points[3 * p + 2]!];
    const away = 1e-4 * smallest;
    const slopes = [0, 1, 2].map((axis) => {
      const [before, after] = [-away, away].map((by) => {
        const [x, y, z] = at.map((v, i) => (i === axis ? v + by : v));
        return valueAt(field, x!, y!, z!);
      });
      return before! - after!;
    }) as [number, number, number];
    // About how far off the bound is, by how steep it is here, along the axes
    // with values on both sides.
    const steepness =
      Math.hypot(...slopes.filter(Number.isFinite)) / (2 * away);
    const value = Math.abs(valueAt(field, ...at));
    if (value > 0.05 * smallest * steepness) return "off";
    return unit(slopes);
  };
  /** The triangles through `corners`, with a vertex for each point. */
  const triangles = (corners: readonly number[], field?: Field) => {
    const vertices = new Map<number, number>();
    const smooth = new Map<number, Three | "off" | undefined>();
    const out: number[] = [];
    for (let i = 0; i < corners.length; i += 3) {
      const three = [corners[i]!, corners[i + 1]!, corners[i + 2]!];
      const flat = faceNormal(points, three);
      // One with no area encloses nothing.
      if (!flat) continue;
      const facing = three.map((p) => {
        if (field && !smooth.has(p)) smooth.set(p, outward(field, p));
        return field ? smooth.get(p) : flat;
      });
      // A wall where values stop is flat up to where it meets the bound.
      const wall = facing.includes("off");
      for (const [corner, p] of three.entries()) {
        const normal = facing[corner];
        // Where the solid ends for want of a value, or at a corner of its
        // own, the slopes say nothing of which way the triangle faces.
        if (wall || !normal || normal === "off" || dot(normal, flat) < 0.3) {
          out.push(addVertex(p, flat));
          continue;
        }
        let vertex = vertices.get(p);
        if (vertex === undefined) {
          vertex = addVertex(p, normal);
          vertices.set(p, vertex);
        }
        out.push(vertex);
      }
    }
    return out;
  };
  const sides = bounds.map(({ field, included }, b) => ({
    triangles: new Uint32Array(triangles(found[firstSide + b]!, field)),
    included,
  }));
  const ends = found.slice(1, firstSide).flatMap((each) => triangles(each));
  return {
    ...empty,
    positions: new Float64Array(positions),
    normals: new Float32Array(normals),
    sides: sides.filter((side) => side.triangles.length > 0),
    ends: new Uint32Array(ends),
  };
}
