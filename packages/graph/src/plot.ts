// What an image's rows draw in its window, in graph coordinates: each curve
// cut off exactly at the window's edges, each region's outline, and marks.
import {
  compileCurve,
  compileEquationKeyPoints,
  compileHolds,
  compileKeyPoints,
  compileRegion,
  denseBranches,
  type CurveSample,
  type RegionSample,
  type Scope,
} from "@bamboo-math/compute";
import type { Relation } from "@bamboo-math/structs";
import type { Curve, Region, RowMeaning } from "./rows.js";

export type Place = readonly [x: number, y: number];
export type Range = readonly [from: number, to: number];

/** The part of the plane an image shows, and how many pixels a unit takes. */
export interface Window {
  readonly x: Range;
  readonly y: Range;
  readonly scale: readonly [x: number, y: number];
}

/** An unbroken line within the window. */
export interface Stretch {
  readonly points: readonly Place[];
  readonly stroke: "solid" | "dashed" | "dotted";
}

/**
 * A stretch where a curve goes back and forth too closely to see, within the
 * window: the lowest and highest place it reaches, all along it.
 */
export type Band = readonly (readonly [low: Place, high: Place])[];

/**
 * A rectangle full of lines too close together to see, within the window, by
 * its corners at the bottom left and top right.
 */
export type Area = readonly [from: Place, to: Place];

/** A place a curve turns or crosses an axis. */
export interface Key {
  readonly at: Place;
  /** Whether it's furthest up (or right, for x as a function of y) nearby. */
  readonly turn?: "max" | "min";
  readonly crosses: readonly ("x" | "y")[];
  /** The axes it turns back from, of those a curve along neither crosses. */
  readonly touches?: readonly ("x" | "y")[];
}

export interface PlottedCurve {
  readonly along: "x" | "y";
  readonly stretches: readonly Stretch[];
  readonly bands: readonly Band[];
  readonly areas?: readonly Area[];
  readonly keys: readonly Key[];
}

export interface PlottedRegion {
  /** The loops around what's shaded. Filled as one, none overlap. */
  readonly loops: readonly (readonly Place[])[];
  readonly triangles: readonly Place[];
  readonly sides: readonly Stretch[];
  readonly bands: readonly Band[];
  readonly areas: readonly Area[];
}

/** All one row draws in the window. */
export interface Plot {
  readonly curves: readonly PlottedCurve[];
  readonly region?: PlottedRegion;
  readonly points: readonly Place[];
  readonly holes: readonly Place[];
  readonly dots: readonly Place[];
  readonly asymptotes: readonly {
    readonly axis: "x" | "y";
    readonly at: number;
  }[];
}

const isIn = (value: number, [from, to]: Range) => value >= from && value <= to;
const inWindow = ([x, y]: Place, window: Window) =>
  isIn(x, window.x) && isIn(y, window.y);

/** The part of the line from `a` to `b` in the window, as how far along. */
function clipSegment(a: Place, b: Place, window: Window): Range | undefined {
  let [from, to] = [0, 1];
  for (const axis of [0, 1] as const) {
    const [low, high] = axis === 0 ? window.x : window.y;
    const by = b[axis] - a[axis];
    if (by === 0) {
      if (!isIn(a[axis], [low, high])) return undefined;
      continue;
    }
    const [enter, leave] = [(low - a[axis]) / by, (high - a[axis]) / by];
    from = Math.max(from, Math.min(enter, leave));
    to = Math.min(to, Math.max(enter, leave));
  }
  return from < to ? [from, to] : undefined;
}

/** A line cut into the parts of it within the window. */
export function clip(points: readonly Place[], window: Window): Place[][] {
  const parts: Place[][] = [];
  let part: Place[] = [];
  const finish = () => {
    if (part.length > 1) parts.push(part);
    part = [];
  };
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const found = clipSegment(a, b, window);
    if (!found) {
      finish();
      continue;
    }
    const at = (t: number): Place =>
      t === 0
        ? a
        : t === 1
          ? b
          : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (found[0] > 0 || part.length === 0) {
      finish();
      part.push(at(found[0]));
    }
    part.push(at(found[1]));
    if (found[1] < 1) finish();
  }
  finish();
  return parts;
}

/** How a boundary's line is drawn at a place. */
type StrokeAt = (place: Place) => Stretch["stroke"] | undefined;

/**
 * A boundary's stroke, from testing its relation there and a pixel and a half
 * to either side: solid where it holds on the line, dashed where it holds only
 * beside it, and nothing where it holds on neither side.
 */
function boundaryStroke(
  { boundary, along }: Curve,
  scope: Scope,
  { scale }: Window,
): StrokeAt | undefined {
  if (!boundary) return undefined;
  const holdsAt = compileHolds(boundary, scope, ["x", "y"]);
  const [dx, dy] = along === "x" ? [0, 1.5 / scale[1]] : [1.5 / scale[0], 0];
  return ([x, y]) =>
    holdsAt(x, y)
      ? "solid"
      : holdsAt(x - dx, y - dy) || holdsAt(x + dx, y + dy)
        ? "dashed"
        : undefined;
}

/** A sampled curve's lines within the window. */
function stretchesOf(
  { pieces }: CurveSample,
  along: "x" | "y",
  window: Window,
  strokeAt: StrokeAt,
): Stretch[] {
  const [low, high] = along === "x" ? window.y : window.x;
  const far = 10 * (high - low);
  const place = (t: number, v: number): Place => {
    // An end at a pole runs off the window.
    const to = v === Infinity ? high + far : v === -Infinity ? low - far : v;
    return along === "x" ? [t, to] : [to, t];
  };
  return pieces.flatMap((piece) => {
    const points = piece.filter(({ v }) => !Number.isNaN(v));
    const strokes = points.map(({ t, v }) =>
      Number.isFinite(v) ? strokeAt(place(t, v)) : null,
    );
    // An end at a pole takes the stroke of the point beside it.
    const strokeOf = (i: number) =>
      strokes[i] === null ? strokes[i === 0 ? 1 : i - 1] : strokes[i];
    const found: Stretch[] = [];
    for (let from = 0; from < points.length;) {
      const stroke = strokeOf(from) ?? undefined;
      let to = from + 1;
      while (to < points.length && (strokeOf(to) ?? undefined) === stroke) to++;
      if (stroke) {
        // Through the next run's first point, so that runs meet.
        const run = points.slice(from, to + 1).map(({ t, v }) => place(t, v));
        for (const part of clip(run, window)) {
          found.push({ points: part, stroke });
        }
      }
      from = to;
    }
    return found;
  });
}

/** The parts of bands in the window, cut off at its edges. */
function bandsIn(
  bands: readonly (readonly (readonly [Place, Place])[])[],
  window: Window,
): Band[] {
  const within = ([x, y]: Place): Place => [
    Math.min(Math.max(x, window.x[0]), window.x[1]),
    Math.min(Math.max(y, window.y[0]), window.y[1]),
  ];
  return bands.flatMap((band) => {
    const found: [Place, Place][][] = [];
    let run: [Place, Place][] = [];
    const finish = () => {
      if (run.length > 1) found.push(run);
      run = [];
    };
    for (const [low, high] of band) {
      if (clipSegment(low, high, window)) run.push([within(low), within(high)]);
      else finish();
    }
    finish();
    return found;
  });
}

/** Pixels between samples, and half that for curves. */
const spacing = 2;

function sampleCurve(curve: Curve, scope: Scope, window: Window) {
  const { along, node } = curve;
  const axis = along === "x" ? 0 : 1;
  const range = window[along];
  const step = spacing / 4 / window.scale[axis];
  const found = denseBranches(node, scope, along);
  const dense = found && "branches" in found ? found : undefined;
  const at = ({ t, v }: { t: number; v: number }): Place =>
    along === "x" ? [t, v] : [v, t];

  const solid =
    !dense || dense.where.length > 0
      ? compileCurve(node, scope, along)({ [along]: range }, step)
      : undefined;
  const dotted = (dense?.branches ?? []).map((branch) =>
    compileCurve(branch.node, scope, along, { where: dense!.where })(
      { [along]: range },
      step,
    ),
  );
  const strokeAt = boundaryStroke(curve, scope, window) ?? (() => "solid");
  const stretches = [
    ...(solid ? stretchesOf(solid, along, window, strokeAt) : []),
    ...dotted.flatMap((sample) =>
      stretchesOf(sample, along, window, () => "dotted"),
    ),
  ];
  const samples = solid ? [solid, ...dotted] : dotted;
  const bands = samples.flatMap((sample) =>
    sample.bands.map((band) =>
      band
        .map(({ t, low, high }): [Place, Place] => {
          const [least, most] = window[along === "x" ? "y" : "x"];
          const far = most - least;
          return [
            at({ t, v: Math.max(low, least - far) }),
            at({ t, v: Math.min(high, most + far) }),
          ];
        })
        // A boundary is drawn only where its region is on it or beside it.
        .filter((ends) => ends.some((end) => strokeAt(end) !== undefined)),
    ),
  );
  const isInBand = (t: number) =>
    samples.some((sample) =>
      sample.bands.some((band) => band[0]!.t <= t && t <= band.at(-1)!.t),
    );
  const across = along === "x" ? "y" : "x";
  const keys =
    dense || curve.boundary
      ? []
      : compileKeyPoints(
          node,
          scope,
          along,
        )({ [along]: range }, step)
          .filter((key) => inWindow(at(key), window) && !isInBand(key.t))
          .map(({ kinds, ...key }): Key => ({
            at: at(key),
            ...(kinds.includes("max") && { turn: "max" }),
            ...(kinds.includes("min") && { turn: "min" }),
            crosses: [
              ...(kinds.includes("zero") ? [along] : []),
              ...(kinds.includes("start") ? [across] : []),
            ] as ("x" | "y")[],
          }));
  return {
    plotted: { along, stretches, bands: bandsIn(bands, window), keys },
    holes: solid?.holes.map(at) ?? [],
    dots:
      solid?.dots.map((dot) => ({
        at: at(dot),
        // All there is of the curve there, and not an end of a piece.
        lone: !solid.pieces.some(
          (piece) =>
            piece.length > 1 &&
            (piece[0]!.t === dot.t || piece.at(-1)!.t === dot.t),
        ),
      })) ?? [],
    asymptotes: samples.flatMap((sample) =>
      sample.asymptotes.map((place) => ({ axis: along, at: place })),
    ),
  };
}

/** Places every `spacing` pixels across a range, and at both ends. */
function placesIn([from, to]: Range, scale: number): number[] {
  const count = Math.max(Math.ceil(((to - from) * scale) / spacing), 1);
  return Array.from(
    { length: count + 1 },
    (_, i) => from + ((to - from) * i) / count,
  );
}

/** The places to sample a region or an equation's curve at. */
const stepsIn = ({ x, y, scale }: Window) => ({
  x: placesIn(x, scale[0]),
  y: placesIn(y, scale[1]),
});

/**
 * The loops around a region's triangles. Triangles filled one by one show
 * hairlines between them, so the edges two share are left out and the rest
 * joined end to end. Each triangle turns the same way first, so an edge that
 * two share runs both ways.
 */
export function outline({ positions, triangles }: RegionSample): Place[][] {
  const place = (i: number): Place => [
    positions[2 * i]!,
    positions[2 * i + 1]!,
  ];
  const keyOf = ([x, y]: Place) => `${x + 0},${y + 0}`;
  /** Where each edge goes from a place, and how many times. */
  const edges = new Map<string, { from: Place; to: Map<string, Place[]> }>();
  const add = (from: Place, to: Place) => {
    const [a, b] = [keyOf(from), keyOf(to)];
    if (a === b) return;
    const back = edges.get(b)?.to.get(a);
    if (back?.length) {
      back.pop();
      if (back.length === 0) edges.get(b)!.to.delete(a);
      return;
    }
    let out = edges.get(a);
    if (!out) edges.set(a, (out = { from, to: new Map() }));
    const same = out.to.get(b);
    if (same) same.push(to);
    else out.to.set(b, [to]);
  };
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => place(triangles[i + k]!)) as [
      Place,
      Place,
      Place,
    ];
    const turn = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (turn === 0) continue;
    const [second, third] = turn > 0 ? [b, c] : [c, b];
    add(a, second);
    add(second, third);
    add(third, a);
  }
  const loops: Place[][] = [];
  for (const [start, { from, to }] of edges) {
    while (to.size > 0) {
      const loop = [from];
      let here = start;
      do {
        const out = edges.get(here)!.to;
        const [next, places] = out.entries().next().value!;
        loop.push(places.pop()!);
        if (places.length === 0) out.delete(next);
        here = next;
      } while (here !== start);
      loops.push(loop);
    }
  }
  return loops;
}

function sampleRegion(
  { relation, flat }: Region,
  scope: Scope,
  window: Window,
) {
  const sample = compileRegion(relation, scope, ["x", "y"])(
    { x: window.x, y: window.y },
    stepsIn(window),
  );
  const { positions, triangles } = sample;
  const middles: Place[] = [];
  for (let i = 0; i < triangles.length; i += 3) {
    const corners = [0, 1, 2].map((k) => triangles[i + k]!);
    middles.push([
      corners.reduce((sum, c) => sum + positions[2 * c]!, 0) / 3,
      corners.reduce((sum, c) => sum + positions[2 * c + 1]!, 0) / 3,
    ]);
  }
  return {
    region: {
      loops: outline(sample),
      triangles: middles,
      sides: flat
        ? []
        : sample.sides.flatMap(({ line, included }) =>
            clip(line, window).map((points): Stretch => ({
              points,
              stroke: included ? "solid" : "dashed",
            })),
          ),
      bands: flat ? [] : bandsIn(sample.bands, window),
      areas: flat ? [] : sample.areas,
    },
    holes: flat ? [] : sample.holes,
    dots: flat ? [] : sample.dots,
    asymptotes: flat
      ? []
      : sample.asymptotes.map(({ variable, at }) => ({
          axis: variable as "x" | "y",
          at,
        })),
  };
}

/** The key points of an equation's curve that isn't solved. */
function keysOf(equation: Relation, scope: Scope, window: Window): Key[] {
  const found = compileEquationKeyPoints(equation, scope, ["x", "y"])(
    { x: window.x, y: window.y },
    stepsIn(window),
  );
  return found.map(({ at, zeros, turns }): Key => {
    const turnOf = (axis: "x" | "y") =>
      turns.find(({ variable }) => variable === axis)?.kind;
    const turn = turnOf("y");
    // On the x-axis y is 0, and it turns back from there if y does.
    const crosses = (["x", "y"] as const).filter((axis) =>
      zeros.includes(axis === "x" ? "y" : "x"),
    );
    return {
      at,
      ...(turn && { turn }),
      crosses,
      touches: crosses.filter((axis) => turnOf(axis === "x" ? "y" : "x")),
    };
  });
}

/** Whether two places are within a pixel of each other. */
export const together = (a: Place, b: Place, { scale }: Window) =>
  Math.hypot((a[0] - b[0]) * scale[0], (a[1] - b[1]) * scale[1]) < 1;

/** Works out all that a row draws in the window. */
export function plotRow(
  meaning: RowMeaning,
  scope: Scope,
  window: Window,
): Plot {
  const curves = (meaning.curves ?? []).map((curve) =>
    sampleCurve(curve, scope, window),
  );
  const region = meaning.region && sampleRegion(meaning.region, scope, window);
  const isCurve = meaning.region?.curve === true;
  const traced: PlottedCurve[] =
    region && isCurve
      ? [
          {
            along: "x",
            stretches: region.region.sides,
            bands: region.region.bands,
            areas: region.region.areas,
            keys: keysOf(meaning.region!.relation as Relation, scope, window),
          },
        ]
      : [];
  // Two ends that meet, as a circle's halves do, need no dot. A lone point
  // needs one, but only one.
  const dots = curves.flatMap(({ dots: own }, i) =>
    own
      .filter(
        ({ at, lone }) =>
          !curves.some(
            (other, k) =>
              k !== i &&
              other.dots.some(
                (dot) =>
                  together(at, dot.at, window) &&
                  (!dot.lone || (lone && k < i)),
              ),
          ),
      )
      .map(({ at }) => at),
  );
  const shown = (places: readonly Place[]) =>
    places.filter((place) => inWindow(place, window));
  const asymptotes = [
    ...curves.flatMap((curve) => curve.asymptotes),
    ...(region?.asymptotes ?? []),
  ];
  return {
    curves: [...curves.map(({ plotted }) => plotted), ...traced],
    ...(region && !isCurve && { region: region.region }),
    points: shown((meaning.points ?? []).map(({ x, y }): Place => [x, y])),
    holes: shown([
      ...curves.flatMap(({ holes }) => holes),
      ...(region?.holes ?? []),
    ]),
    dots: shown([...dots, ...(region?.dots ?? [])]),
    // Both halves of a curve can have the same one.
    asymptotes: asymptotes.filter(
      ({ axis, at }, i) =>
        isIn(at, window[axis]) &&
        asymptotes.findIndex((a) => a.axis === axis && a.at === at) === i,
    ),
  };
}
