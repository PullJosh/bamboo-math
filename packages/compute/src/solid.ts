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

/**
 * A `SolidSide` is one of the surfaces that bound a solid, such as `z = xy` for
 * the solid `z > xy`. For an equation, it's the equation's whole surface. You
 * get them from {@link compileSolid}, one for each inequality that has to hold.
 */
export interface SolidSide {
  /**
   * The side's triangles, as three vertex numbers each. The vertices are in the
   * sample's `positions`. Seen from outside the solid, the triangles go
   * counterclockwise.
   */
  readonly triangles: Uint32Array;
  /**
   * Whether the side is part of the solid: `true` for `z ≥ xy` and `false` for
   * `z > xy`. You might draw one that isn't more faintly.
   */
  readonly included: boolean;
}

/**
 * A `SolidSample` holds everything you need to draw a 3D inequality such as
 * `z > xy`, or the surface of an equation. You get one from the function that
 * {@link compileSolid} returns.
 *
 * Draw the triangles of its `sides` and `ends`, which together enclose the solid
 * with no gaps. They share one list of vertices, in `positions` and `normals`.
 * The other properties are for conditions that leave out a surface, hold only
 * along lines or at points, or wave very fast.
 */
export interface SolidSample {
  /**
   * The vertices, as three numbers each: the values of the variables, in the order
   * you gave their names. Vertex `n` starts at index `3 * n`.
   */
  readonly positions: Float64Array;
  /**
   * The direction the solid's outside faces at each vertex, for lighting it. There
   * are three numbers for each, in the same order as `positions`: a unit vector
   * pointing out of the solid. An equation's surface has no outside, so its normals
   * point to where the equation's left side is greater than its right.
   */
  readonly normals: Float32Array;
  /**
   * The surfaces where the solid itself stops, one for each inequality that bounds
   * it. For an equation, its surface.
   */
  readonly sides: readonly SolidSide[];
  /**
   * The flat triangles that close the solid where your ranges cut it off, though
   * it really goes on. As in a side, there are three vertex numbers for each. An
   * equation has none.
   */
  readonly ends: Uint32Array;
  /**
   * For an equation, the space to fill where drawing a surface isn't enough.
   * That's where its surface waves too fast for the samples to show, as that of
   * `sin(1000xyz) = 0` does, or where it holds all through some space, as
   * `|x| = x` does where `x ≥ 0`. It's cut off at the ends of your ranges, and
   * it's missing when there's no such space.
   */
  readonly filled?: FilledSpace;
  /**
   * Surfaces that don't enclose anything. Some are left out of the solid, as
   * `z ≠ x` leaves out a plane, and have `included` as `false`. Others are all
   * there is of it, as the plane where `(x − z)² ≤ 0` is, and have it as `true`.
   */
  readonly sheets: readonly SolidSide[];
  /**
   * Lines where the condition holds with nothing around them, such as where two
   * equations both hold, as in `x = y = z`, or all there is of `x² + z² ≤ 0`. Each
   * is a list of places, as three numbers each.
   */
  readonly lines: readonly Float64Array[];
  /**
   * Single points where the condition holds with nothing around them, as three
   * numbers each.
   */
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
 * Turns a 3D inequality such as `z > xy` into triangles that enclose the solid
 * where it holds, ready to draw. It also draws the surface of an equation that
 * isn't solved for `z`, such as `x² + y² + z² = 9`.
 *
 * Call `compileSolid` once per condition. It returns a function that you call
 * with the ranges that are in view and the distance between samples, as in
 * `sample({ x: [-5, 5], y: [-5, 5], z: [-5, 5] }, 0.25)`. The ranges make a box,
 * and the solid is cut off at its walls.
 *
 * You get back a {@link SolidSample}. Draw its `sides`, where the solid itself
 * stops, and its `ends`, where only the box cuts it off. Together they close the
 * shape with no gaps, so you can draw it as a filled object instead of a hollow
 * shell.
 *
 * You can pass:
 *
 * - **An inequality**, such as `z > xy`, or a chain such as `0 < z < xy`.
 * - **Several conditions**, as a system or combined with `and`, `or` and `not`.
 * - **An equation**, such as `x² + y² + z² = 9`. It encloses nothing, so you get
 *   its surface as one side, and no `ends`. Where all there is of it is lines or
 *   points, as for `|x| + |z| = 0`, they're in `lines` and `points`.
 * - **An equation with inequalities**, such as `z = xy < 3`. You get the part of
 *   the surface where the rest holds.
 * - **Several equations** that all have to hold. Two give the `lines` where their
 *   surfaces meet, as `x = y = z` does, and three give `points`.
 *
 * If you can write an equation as `z = …`, {@link compileSurface} finds more
 * about it, such as where it breaks.
 *
 * **How precise it is.** Nothing has to be solved for, so even `sin(xyz) > 0`
 * works. The sides are found between neighboring samples, so anything narrower
 * than `step` can be missed. Sides meet in sharp edges, except inside an `or` or
 * a `not`, where edges are rounded off to about the size of a step.
 *
 * **Where part of the condition has no value.** The solid stops there. So
 * `z < √(1 − x² − y²)` is cut off by a cylinder, since the square root has a
 * value only inside the unit circle.
 *
 * **Sides that wave too fast.** The side of `z < sin(1000xy)` goes up and down
 * many times between one sample and the next. The solid is filled up to the
 * tops of the waves there. For an equation, you get the space its surface passes
 * through as `filled`.
 *
 * **Solids that aren't solid.** Where a negative number is raised to a power
 * that varies, as in `y < x^x` where `x < 0`, the solutions are only separate
 * thin sheets. They're left out, and {@link compileDenseSolid} draws them.
 *
 * @param condition - The inequality, equation or combination of them to draw,
 *   such as `z > xy`. Build it with functions such as `gt` from
 *   `@bamboo-math/structs`, or parse math that someone typed.
 * @param scope - The values of any other symbols and functions in it, such as
 *   `{ a: 2 }` for `z > axy`. Pass `{}` if there are none.
 * @param variables - The names of the three variables, such as
 *   `["x", "y", "z"]`. Their order is the order of the coordinates you get back.
 *
 * @returns A function that takes two arguments:
 *
 * - `ranges`: the lowest and highest value of each variable, as in
 *   `{ x: [-5, 5], y: [-5, 5], z: [-5, 5] }`. It throws a `TypeError` if one is
 *   missing.
 * - `step`: the distance between samples. A smaller one gives a smoother solid,
 *   but takes much longer: half the step is eight times as many samples. For a
 *   grid that's finer in some places, list the places to sample at for each
 *   variable instead, as in `{ x: [0, 1, 4], y: [0, 2, 4], z: [0, 4] }`.
 *
 * @example
 * ```ts
 * import { compileSolid } from "@bamboo-math/compute";
 * import { gt, multiply } from "@bamboo-math/structs";
 *
 * const sample = compileSolid(gt("z", multiply("x", "y")), {}, ["x", "y", "z"]);
 * const { positions, normals, sides, ends } = sample(
 *   { x: [-5, 5], y: [-5, 5], z: [-5, 5] },
 *   0.25,
 * );
 * sides.map((side) => side.included); // → [false], since > leaves out z = xy
 *
 * // The corners of the first triangle, each as x, y, z:
 * [0, 1, 2].map((k) => {
 *   const vertex = sides[0]!.triangles[k]!;
 *   return positions.slice(3 * vertex, 3 * vertex + 3);
 * });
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
