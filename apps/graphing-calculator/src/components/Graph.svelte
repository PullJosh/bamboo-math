<script lang="ts">
  // The graph: a grid and axes, shaded regions, each curve sampled twice per
  // pixel with compute's `compileCurve` (which also finds its holes, ends and
  // asymptotes), and points. Drag to pan, scroll to zoom. Curves that are
  // dense with points, as (−2)^x is on 2^x and −2^x, shimmer on a canvas of
  // their own above the graph. Each curve's key points (where it crosses an
  // axis or turns) are gray dots, which show their coordinates when clicked.
  //
  // It's one scene in space, drawn with WebGPU by `scene`, and 1D, 2D and 3D
  // are places to see it from, which the camera moves between. In 3D, an
  // equation in x and y is the surface its curve sweeps out along z, and
  // the curve itself isn't shown. Other surfaces are sampled on a grid, and
  // dragging turns the graph. That's from outside, as a snow globe; the camera
  // can also be immersed in the graph, where everything goes on into fog. That
  // captures the mouse, to look around by moving it and fly with keys. Esc
  // lets go of it, and then the camera stays still until the graph is clicked.
  // In 1D, each row's set of numbers is on the number line.
  //
  // The math runs in web workers, through compute's client: each curve and
  // region is compiled there once, and each view asks the compiled
  // functions for what it needs, a batch at a time, then draws. One view is
  // drawn at a time, with the latest asked for next, so the page never waits
  // on the math, and math that runs on too long is stopped: what it was for
  // isn't drawn.
  import {
    elementsBetween,
    evaluateFloat,
    type CurveSample,
    type Scope,
  } from "@bamboo-math/compute";
  import type { Compiled, ComputeClient } from "@bamboo-math/compute/client";
  import type { Node } from "@bamboo-math/structs";
  import { onDestroy, untrack } from "svelte";
  import {
    fitCanvas,
    shimmer,
    type ShimmerLine,
    type RayEnd,
    type ShimmerRay,
    type ShimmerRegion,
  } from "./shimmer";
  import { graphCompute } from "./compute";
  import type { Curve, Point, Region, SpacePoint, Surface } from "./interpret";
  import KeyPointLabel from "./KeyPointLabel.svelte";
  import { axes, majorStep, minorsIn, type Label } from "./scene/axes";
  import {
    between,
    cameraOf,
    ballRadius,
    defaultOrbit,
    directionsOf,
    eyeOf,
    fogEnd,
    middleFrom,
    poseOf,
    smoothstep,
    type Camera,
    type Dimension,
    type Frame,
    type Orbit,
    type Pose,
    type Vec3,
  } from "./scene/camera";
  import { Renderer, type Layer } from "./scene/renderer";
  import {
    acrossAxes,
    clipLine,
    colorOf,
    heightField,
    landscape,
    landscapeCells,
    patchSide,
    type Patch,
    distanceTo,
    distanceToField,
    Shapes,
    sheet,
    type CurvePoint,
    type LineStyle,
  } from "./scene/shapes";

  interface Props {
    regions: readonly { region: Region; color: string }[];
    /**
     * Curves to draw, with the row each is from: where two curves from one
     * row meet end to end, as the halves of a circle do, neither end gets
     * a dot.
     */
    curves: readonly { curve: Curve; color: string; row: number }[];
    points: readonly { point: Point; color: string }[];
    /** Sets of numbers to draw on the number line, in 1D. */
    lines: readonly { set: Node; color: string }[];
    /** Surfaces to draw in 3D, besides those the curves sweep out. */
    surfaces: readonly { surface: Surface; color: string; row: number }[];
    spacePoints: readonly { point: SpacePoint; color: string; row: number }[];
    scope: Scope;
    /** How many dimensions to show. */
    dimension: Dimension;
    /** The rows with something to draw in 3D, but none of it in view. */
    outOfView?: readonly number[];
  }

  let {
    regions,
    curves,
    points,
    lines,
    surfaces,
    spacePoints,
    scope,
    dimension = $bindable(),
    outOfView = $bindable([]),
  }: Props = $props();

  /** What a compute function compiled in a worker is. */
  type CompiledBy<K extends keyof ComputeClient> = Awaited<
    ReturnType<ComputeClient[K]>
  >;
  type Sampler = CompiledBy<"compileCurve">;
  type KeyPoints = CompiledBy<"compileKeyPoints">;
  type Test = CompiledBy<"compileHolds">;
  type Line = CompiledBy<"compileFloat">;
  type Share = CompiledBy<"compileDenseShare">;
  type Height = Compiled<(...values: number[]) => number>;
  /** Something kept in a worker until it's disposed of. */
  type Kept = { dispose(): void };

  /**
   * A curve compiled in a worker, with the branches it's dense on. A curve
   * dense everywhere, as (−2)^x is, has no solid part to draw.
   */
  interface CompiledCurve {
    curve: Curve;
    color: string;
    row: number;
    /** A boundary's key points aren't marked, nor a dense curve's. */
    keyPoints?: KeyPoints;
    sample?: Sampler;
    dense: Sampler[];
    /** Whether the relation the curve is a boundary of holds at a point. */
    boundary?: Test;
  }

  /**
   * A region compiled in a worker: what it needs to be solid, and its dense
   * part's share of solutions, boundaries and branches.
   */
  interface CompiledRegion {
    region: Region;
    color: string;
    holdsAt: Test;
    boundaries: Line[];
    /** Whether the region has a solid part at all. */
    solid: boolean;
    dense?: {
      share: Share;
      boundaries: Line[];
      branches: Test[];
      branchBoundaries: Line[][];
      where: Test[];
    };
  }

  /** A surface compiled in a worker. */
  interface CompiledSurface {
    surface: Surface;
    color: string;
    row: number;
    /** Its height, from the coordinates on its other two axes. */
    heightAt: Height;
  }

  let compiled: CompiledCurve[] = $state.raw([]);
  let compiledRegions: CompiledRegion[] = $state.raw([]);
  /** What the curves and regions drawn now keep in the workers. */
  let keptNow: Kept[] = [];

  /** `found`, noted in `kept` to dispose of later. */
  async function keep<T extends Kept>(found: Promise<T>, kept: Kept[]) {
    const value = await found;
    kept.push(value);
    return value;
  }

  async function compileCurve(
    { curve, color, row }: Props["curves"][number],
    sent: Curve,
    scope: Scope,
    compute: ComputeClient,
    kept: Kept[],
  ): Promise<CompiledCurve> {
    const found = await compute.denseBranches(sent.node, scope, sent.along);
    const dense = found && "branches" in found ? found : undefined;
    const solid = !dense || dense.where.length > 0;
    const [keyPoints, sample, denseSamples, boundary] = await Promise.all([
      !dense && !sent.boundary
        ? keep(compute.compileKeyPoints(sent.node, scope, sent.along), kept)
        : undefined,
      solid
        ? keep(compute.compileCurve(sent.node, scope, sent.along), kept)
        : undefined,
      Promise.all(
        (dense?.branches ?? []).map((branch) =>
          keep(
            compute.compileCurve(branch.node, scope, sent.along, {
              where: dense!.where,
            }),
            kept,
          ),
        ),
      ),
      sent.boundary
        ? keep(compute.compileHolds(sent.boundary, scope, ["x", "y"]), kept)
        : undefined,
    ]);
    return {
      curve,
      color,
      row,
      keyPoints,
      sample,
      dense: denseSamples,
      boundary,
    };
  }

  async function compileRegion(
    { region, color }: Props["regions"][number],
    sent: Region,
    scope: Scope,
    compute: ComputeClient,
    kept: Kept[],
  ): Promise<CompiledRegion> {
    const xy = ["x", "y"];
    const line = (node: Node) =>
      keep(compute.compileFloat(node, scope, sent.along), kept);
    const test = (node: Node) =>
      keep(compute.compileHolds(node, scope, xy), kept);
    const dense = sent.dense;
    const [holdsAt, boundaries, denseCompiled] = await Promise.all([
      test(sent.relation),
      Promise.all(sent.boundaries.map(line)),
      dense &&
        Promise.all([
          keep(compute.compileDenseShare(sent.relation, scope, xy), kept),
          Promise.all(dense.boundaries.map(line)),
          Promise.all(dense.branches.map(test)),
          Promise.all(
            dense.branchBoundaries.map((own) => Promise.all(own.map(line))),
          ),
          Promise.all(dense.where.map(test)),
        ]),
    ]);
    return {
      region,
      color,
      holdsAt,
      boundaries,
      solid: !dense || dense.where.length > 0,
      dense: denseCompiled && {
        share: denseCompiled[0],
        boundaries: denseCompiled[1],
        branches: denseCompiled[2],
        branchBoundaries: denseCompiled[3],
        where: denseCompiled[4],
      },
    };
  }

  let compiledSurfaces: CompiledSurface[] = $state.raw([]);
  let surfacesKept: Kept[] = [];
  let surfacesKey = "[]";
  let surfacesCompiling = 0;

  const axisNames = ["x", "y", "z"] as const;

  // Surfaces are compiled as curves are, but only 3D has any: the ones from
  // before stay while the camera leaves it.
  $effect(() => {
    if (dimension !== 3) return;
    const given = surfaces;
    const sent = $state.snapshot({ surfaces, scope }) as {
      surfaces: Props["surfaces"];
      scope: Scope;
    };
    const key = given.length > 0 ? JSON.stringify(sent) : "[]";
    if (key === surfacesKey) return;
    surfacesKey = key;
    const generation = ++surfacesCompiling;
    untrack(eraseSurfaces);
    const compute = graphCompute();
    const kept: Kept[] = [];
    void settled(
      sent.surfaces.map(async ({ surface, color, row }) => {
        const across = acrossAxes(axisNames.indexOf(surface.axis));
        const names = across.map((axis) => axisNames[axis]!);
        const heightAt = await keep(
          compute.compileFloat(surface.node, sent.scope, names),
          kept,
        );
        return { surface, color, row, heightAt };
      }),
    ).then((found) => {
      if (generation !== surfacesCompiling) {
        for (const k of kept) k.dispose();
        return;
      }
      surfacesKept = kept;
      compiledSurfaces = found;
    });
  });

  /** Forgets the surfaces drawn, until new ones are. */
  function eraseSurfaces() {
    for (const k of surfacesKept) k.dispose();
    surfacesKept = [];
    compiledSurfaces = [];
    surfacesInView = new Map();
    layers?.space.set(new Shapes());
    compose();
  }

  /** What the curves and regions compiled last were, to tell a real change. */
  let compiledKey = "";
  /** Counts compilings, so only the latest one's result is used. */
  let compiling = 0;

  // Each curve and region compiled in a worker when they change. What was
  // drawn of the old ones is erased at once, so the graph never shows what
  // the expressions no longer say. One that fails to compile, as one that
  // runs on too long does, isn't drawn.
  $effect(() => {
    const given = { curves, regions, scope };
    // Plain copies, which can be sent to a worker.
    const sent = $state.snapshot({
      curves: curves.map((c) => c.curve),
      regions: regions.map((r) => r.region),
      scope,
    }) as { curves: Curve[]; regions: Region[]; scope: Scope };
    const key = JSON.stringify([
      sent,
      curves.map((c) => [c.color, c.row]),
      regions.map((r) => r.color),
    ]);
    if (key === compiledKey) return;
    compiledKey = key;
    const generation = ++compiling;
    untrack(erase);
    const compute = graphCompute();
    const kept: Kept[] = [];
    void Promise.all([
      settled(
        given.curves.map((c, i) =>
          compileCurve(c, sent.curves[i]!, sent.scope, compute, kept),
        ),
      ),
      settled(
        given.regions.map((r, i) =>
          compileRegion(r, sent.regions[i]!, sent.scope, compute, kept),
        ),
      ),
    ]).then(([newCurves, newRegions]) => {
      if (generation !== compiling) {
        for (const k of kept) k.dispose();
        return;
      }
      keptNow = kept;
      compiled = newCurves;
      compiledRegions = newRegions;
    });
  });

  /**
   * Forgets the curves and regions drawn, and what was drawn of them, and
   * shows the graph without them until the new ones are drawn.
   */
  function erase() {
    for (const k of keptNow) k.dispose();
    keptNow = [];
    compiled = [];
    compiledRegions = [];
    layers?.plane.set(new Shapes());
    layers?.curves.set(new Shapes());
    // The curves' sheets are among the surfaces, which are drawn again soon.
    layers?.space.set(new Shapes());
    marked = [];
    shownMarks = [];
    shimmerFrame = undefined;
    shimmering = { frame, lines: [], regions: [] };
    compose();
  }

  onDestroy(() => {
    // A compiling still under way disposes of what it made.
    compiling++;
    surfacesCompiling++;
    for (const k of [...keptNow, ...surfacesKept]) k.dispose();
    keptNow = [];
    surfacesKept = [];
    destroyed = true;
    cancelAnimationFrame(composing);
    renderer?.destroy();
  });

  const noSample: CurveSample = {
    pieces: [],
    holes: [],
    dots: [],
    asymptotes: [],
  };

  let canvas: HTMLCanvasElement | undefined = $state();
  let shimmerCanvas: HTMLCanvasElement | undefined = $state();
  let labelCanvas: HTMLCanvasElement | undefined = $state();
  let width = $state(0);
  let height = $state(0);
  /** The graph point at the middle of the canvas, and pixels per unit. */
  let view = $state({ x: 0, y: 0, z: 0, scale: 50 });

  /** The angles 3D is seen from. */
  let orbit: Orbit = $state({ ...defaultOrbit });
  /** Whether 3D is seen from in among the graph. */
  let immersive = $state(false);
  /** Whether the mouse is captured. Immersed, only then can the camera move. */
  let captured = $state(false);

  let renderer: Renderer | undefined;
  /**
   * What's kept on the GPU: the grid and axes, the regions and what else
   * stays on the plane, the curves that are surfaces in 3D, the number line's
   * sets, the surfaces, and the points over them all.
   */
  let layers:
    | Record<"axes" | "plane" | "curves" | "line" | "space" | "marks", Layer>
    | undefined;
  /** Whether there's no WebGPU to draw with. */
  let unsupported = $state(false);
  let destroyed = false;

  $effect(() => {
    if (!canvas) return;
    void Renderer.create(canvas, () => (unsupported = true))
      .catch(() => undefined)
      .then((created) => {
        if (destroyed) return created?.destroy();
        if (!created) {
          unsupported = true;
          return;
        }
        renderer = created;
        layers = {
          axes: created.layer(),
          plane: created.layer(),
          curves: created.layer(),
          line: created.layer(),
          space: created.layer(),
          marks: created.layer(),
        };
        compose();
        redraw();
      });
  });

  /**
   * The view being drawn: the worker's drawing's own while that's drawn,
   * and the live view while the canvas is put together from it.
   */
  let frame: Frame = { x: 0, y: 0, z: 0, scale: 50, width: 0, height: 0 };

  const screenX = (f: Frame, x: number) => f.width / 2 + (x - f.x) * f.scale;
  const screenY = (f: Frame, y: number) => f.height / 2 - (y - f.y) * f.scale;
  const graphX = (f: Frame, px: number) => f.x + (px - f.width / 2) / f.scale;
  const graphY = (f: Frame, py: number) => f.y - (py - f.height / 2) / f.scale;

  // Where things are on the canvas as it's drawn.
  const toScreenX = (x: number) => screenX(frame, x);
  const toScreenY = (y: number) => screenY(frame, y);
  const toGraphX = (px: number) => graphX(frame, px);
  const toGraphY = (py: number) => graphY(frame, py);

  /** How a piece of a curve is drawn. */
  type Stroke = "solid" | "dashed" | "none";

  /**
   * How a boundary is drawn at each point of its sample, from testing its
   * relation there and a pixel and a half to either side, across the
   * curve: solid where the relation holds on the curve, dashed where it
   * holds only beside it, and not at all where it holds on neither side.
   */
  async function boundaryStrokes(
    holdsAt: Test,
    { pieces }: CurveSample,
    along: "x" | "y",
    f: Frame,
  ): Promise<Map<object, Stroke>> {
    const step = 1.5 / f.scale;
    const points = pieces.flat().filter(({ v }) => Number.isFinite(v));
    const at = (t: number, v: number): [number, number] =>
      along === "x" ? [t, v] : [v, t];
    const tests = points.flatMap(({ t, v }) => [
      at(t, v),
      at(t, v - step),
      at(t, v + step),
    ]);
    const held = await holdsAt.each(tests);
    return new Map(
      points.map((point, i) => [
        point,
        held[3 * i]
          ? "solid"
          : held[3 * i + 1] || held[3 * i + 2]
            ? "dashed"
            : "none",
      ]),
    );
  }

  /** The screen coordinate across a curve for value `v`, kept near the canvas. */
  function across(v: number, along: "x" | "y") {
    const q = along === "x" ? toScreenY(v) : toScreenX(v);
    return Math.min(Math.max(q, -1e4), 1e4);
  }

  /**
   * The parts of a curve through `points` near the frame, each point from the
   * middle of the frame. An end at a pole runs off the frame.
   */
  function nearFrame(
    points: readonly { t: number; v: number }[],
    along: "x" | "y",
  ): (readonly [number, number])[][] {
    const { x, y, width, height, scale } = frame;
    const [t0, v0] = along === "x" ? [x, y] : [y, x];
    const reach = (along === "x" ? height : width) / scale;
    const far = 1e4 / scale;
    const placed = points
      .filter(({ v }) => !Number.isNaN(v))
      .map(({ t, v }): CurvePoint => {
        const from = v - v0;
        return [t - t0, Number.isFinite(from) ? from : Math.sign(from) * far];
      });
    return clipLine(placed, -reach, reach).map((part) =>
      part.map(([t, v]) => (along === "x" ? [t, v] : [v, t])),
    );
  }

  /** Where a curve along `along` runs across the frame. */
  function onScreenRange(f: Frame, along: "x" | "y"): [number, number] {
    return along === "x"
      ? [graphX(f, 0), graphX(f, f.width)]
      : [graphY(f, f.height), graphY(f, 0)];
  }

  /** A light dashed line across the graph at each asymptote. */
  function drawAsymptotes(
    shapes: Shapes,
    { asymptotes }: CurveSample,
    along: "x" | "y",
  ) {
    const style: LineStyle = {
      color: colorOf("#bbbbbb"),
      width: 1.5,
      dash: [6, 6],
    };
    const { x, y, width, height, scale } = frame;
    const reach = (along === "x" ? height : width) / scale / 2;
    for (const t of asymptotes) {
      const ends = [reach, -reach].map(
        (v) =>
          (along === "x" ? [t - x, v, 0] : [v, t - y, 0]) as [
            number,
            number,
            number,
          ],
      );
      shapes.line(ends, style);
    }
  }

  function drawCurve(
    shapes: Shapes,
    curve: Curve,
    { pieces }: CurveSample,
    color: string,
    strokes: Map<object, Stroke> | undefined,
  ) {
    for (const piece of pieces) {
      // A piece is drawn in runs of one stroke, each its own line.
      let stroke: Stroke = "none";
      let run: { t: number; v: number }[] = [];
      const finish = () => {
        if (stroke === "none") return;
        for (const part of nearFrame(run, curve.along)) {
          shapes.line(
            part.map(([x, y]) => [x, y, 0]),
            {
              color: colorOf(color),
              width: 2.5,
              ...(stroke === "dashed" && { dash: [8, 6] }),
            },
          );
        }
      };
      const strokeOf = piece.map((point): Stroke | undefined =>
        !Number.isFinite(point.v)
          ? undefined
          : strokes
            ? strokes.get(point)
            : "solid",
      );
      for (const [i, point] of piece.entries()) {
        // An end at a pole has no point to test, so takes the stroke of the
        // point beside it: the next one at the start of a piece.
        const here: Stroke =
          strokeOf[i] ?? strokeOf[i === 0 ? 1 : i - 1] ?? "solid";
        run.push(point);
        if (i === 0) stroke = here;
        else if (here !== stroke) {
          // The run ends at this point, so runs meet without a gap.
          finish();
          stroke = here;
          run = [point];
        }
      }
      finish();
    }
  }

  /** A curve's point `(t, v)` on screen. */
  function onScreen(
    { t, v }: { t: number; v: number },
    along: "x" | "y",
  ): [number, number] {
    const [x, y] = along === "x" ? [t, v] : [v, t];
    return [toScreenX(x), toScreenY(y)];
  }

  /**
   * Open circles where a curve has holes, and dots at its ends, leaving out
   * the ends in `joined`, where it meets another curve from its row.
   */
  function drawMarks(
    shapes: Shapes,
    { holes, dots }: CurveSample,
    along: "x" | "y",
    color: string,
    joined: (px: number, py: number) => boolean,
  ) {
    for (const [marks, fill] of [
      [holes, "#ffffff"],
      [dots, color],
    ] as const) {
      for (const point of marks) {
        const [px, py] = onScreen(point, along);
        if (marks === dots && joined(px, py)) continue;
        const [x, y] = along === "x" ? [point.t, point.v] : [point.v, point.t];
        shapes.disc([x - frame.x, y - frame.y, 0], {
          radius: 4,
          fill: colorOf(fill),
          stroke: { color: colorOf(color), width: 2 },
        });
      }
    }
  }

  /**
   * The graph value along each line of pixels across the frame (a column
   * for a region along x, a row along y), at the line's middle, as the
   * argument lists of a compiled function of it.
   */
  function linesOf(f: Frame, along: "x" | "y"): [number][] {
    const length = along === "x" ? f.width : f.height;
    return Array.from({ length }, (_, p) => [
      along === "x" ? graphX(f, p + 0.5) : graphY(f, p + 0.5),
    ]);
  }

  /** A stretch of a line of pixels: line `p`, from `from` to `to` across. */
  interface Stretch {
    p: number;
    from: number;
    to: number;
    /** The graph point at its middle. */
    x: number;
    y: number;
  }

  /**
   * Where a region's relation holds, as stretches of each line of pixels
   * across the graph between where its boundaries cross the line: the
   * relation holds or fails throughout each, so one test at the middle
   * decides all. Left out is where it's only dense: those solutions
   * shimmer, and the relation's value there, at the odd pixel that lands on
   * an integer, would shade a stray line.
   */
  async function regionFill(
    region: CompiledRegion,
    f: Frame,
  ): Promise<Stretch[]> {
    if (!region.solid) return [];
    const along = region.region.along;
    const acrossLength = along === "x" ? f.height : f.width;
    const lines = linesOf(f, along);
    const values = await Promise.all(
      region.boundaries.map((b) => b.each(lines)),
    );
    const stretches: Stretch[] = [];
    for (const [p, [t]] of lines.entries()) {
      const cuts = values
        .map((vs) => (along === "x" ? screenY(f, vs[p]!) : screenX(f, vs[p]!)))
        .filter((q) => q > 0 && q < acrossLength)
        .sort((a, b) => a - b);
      const edges = [0, ...cuts, acrossLength];
      for (let i = 0; i + 1 < edges.length; i++) {
        const [from, to] = [edges[i]!, edges[i + 1]!];
        if (to <= from) continue;
        const middle = (from + to) / 2;
        const [x, y] =
          along === "x" ? [t, graphY(f, middle)] : [graphX(f, middle), t];
        stretches.push({ p, from, to, x, y });
      }
    }
    const middles = stretches.map(({ x, y }): [number, number] => [x, y]);
    const [held, ...where] = await Promise.all([
      region.holdsAt.each(middles),
      ...(region.dense?.where ?? []).map((test) => test.each(middles)),
    ]);
    return stretches.filter(
      (_, i) =>
        held![i] && !(region.dense && where.every((w) => w[i] === true)),
    );
  }

  /**
   * A region's dense part on screen. Which branch a point is on depends only
   * on where it is along the region, so each solution is a whole ray across
   * the graph: every point of its line of pixels where its branch holds,
   * starting at a point of the branch's boundary curve, whose specks grow
   * these rays. Its share of solutions at each pixel tints it.
   */
  async function denseRegion(
    region: CompiledRegion,
    f: Frame,
  ): Promise<ShimmerRegion | undefined> {
    const dense = region.dense;
    if (!dense) return undefined;
    const along = region.region.along;
    const length = along === "x" ? f.width : f.height;
    const acrossLength = along === "x" ? f.height : f.width;
    const toScreen = (v: number) =>
      along === "x" ? screenY(f, v) : screenX(f, v);
    const fromScreen = (q: number) =>
      along === "x" ? graphY(f, q) : graphX(f, q);
    /** A point of the graph, given where it is along and across. */
    const point = (t: number, v: number) =>
      (along === "x" ? [t, v] : [v, t]) as [number, number];
    const lines = linesOf(f, along);
    const [boundaryValues, branchBoundaryValues] = await Promise.all([
      Promise.all(dense.boundaries.map((b) => b.each(lines))),
      Promise.all(
        dense.branchBoundaries.map((own) =>
          Promise.all(own.map((b) => b.each(lines))),
        ),
      ),
    ]);
    /** An end of a stretch, with the boundary value there (none at an edge). */
    type Edge = { q: number; v: number | undefined };
    /** Each line's stretches, with where each one's middle is in `middles`. */
    const lineStretches: { start: Edge; end: Edge; m: number }[][] = [];
    const middles: [number, number][] = [];
    for (let p = 0; p < length; p++) {
      const t = lines[p]![0];
      // Each stretch between the boundaries, from one side to the other,
      // with the boundary value at each end (undefined at a screen edge).
      const cuts = boundaryValues
        .map((vs) => vs[p]!)
        .filter((v) => Number.isFinite(v))
        .map((v) => ({ v: v as number | undefined, q: toScreen(v) }))
        .filter(({ q }) => q > 0 && q < acrossLength)
        .sort((a, b) => a.q - b.q)
        // Branches can share a boundary, as both of (ˣ√x)²'s do: one cut,
        // not a stretch of no length between two, whose middle would be on
        // the boundary itself.
        .filter((cut, i, all) => i === 0 || cut.q - all[i - 1]!.q > 1e-6);
      const edges: Edge[] = [
        { q: 0, v: undefined },
        ...cuts,
        { q: acrossLength, v: undefined },
      ];
      lineStretches.push(
        edges.slice(1).map((end, i) => {
          const start = edges[i]!;
          middles.push(point(t, fromScreen((start.q + end.q) / 2)));
          return { start, end, m: middles.length - 1 };
        }),
      );
    }
    const [shares, branchHeld, whereHeld] = await Promise.all([
      dense.share.each(middles),
      Promise.all(dense.branches.map((test) => test.each(middles))),
      Promise.all(dense.where.map((test) => test.each(middles))),
    ]);
    const where = (m: number) => whereHeld.every((held) => held[m] === true);
    const runs: [number, number, number][][] = [];
    const rays = dense.branches.map((): ShimmerRay[][] => []);
    let any = false;
    for (let p = 0; p < length; p++) {
      const stretches = lineStretches[p]!;
      for (const { start, end, m } of stretches) {
        if (end.q <= start.q) continue;
        const share = shares[m]!;
        if (share > 0) {
          (runs[p] ??= []).push([start.q, end.q, share]);
          any = true;
        }
      }
      dense.branches.forEach((_, b) => {
        const holds = (m: number) => branchHeld[b]![m] === true;
        const on = stretches.map(
          ({ start, end, m }) => end.q > start.q && holds(m) && where(m),
        );
        // Where this branch's own boundaries are across the line, even off
        // the screen, or at ±∞ for a boundary too large for a float.
        const own = branchBoundaryValues[b]!.map((vs) =>
          toScreen(vs[p]!),
        ).filter((q) => !Number.isNaN(q));
        /**
         * How a ray ends: on its boundary, at an edge of the screen with its
         * boundary beyond it, or neither (where the branch stops applying,
         * or at an edge with nothing beyond).
         */
        const endAt = (i: number, side: -1 | 1): RayEnd | undefined => {
          const edge = side < 0 ? stretches[i]!.start : stretches[i]!.end;
          const beside = stretches[i + side];
          if (edge.v === undefined) {
            const beyond =
              side < 0
                ? own.some((q) => q <= 0)
                : own.some((q) => q >= acrossLength);
            return beyond ? "beyond" : undefined;
          }
          if (!beside || holds(beside.m)) return undefined;
          return where(beside.m) ? "boundary" : undefined;
        };
        for (let i = 0; i < stretches.length; i++) {
          if (!on[i]) continue;
          let k = i;
          while (k + 1 < stretches.length && on[k + 1]) k++;
          (rays[b]![p] ??= []).push({
            from: stretches[i]!.start.q,
            to: stretches[k]!.end.q,
            fromEnd: endAt(i, -1),
            toEnd: endAt(k, 1),
          });
          any = true;
          i = k;
        }
      });
    }
    if (!any) return undefined;
    return {
      color: region.color,
      along,
      lines: length,
      rays,
      shares: runs,
    };
  }

  /**
   * A key point, in graph coordinates, with each coordinate exactly where
   * compute knows it, and the row its curve is from.
   */
  interface Marked {
    row: number;
    x: number;
    y: number;
    exactX?: Node;
    exactY?: Node;
  }

  /** A key point whose coordinates are shown, by where it was last found. */
  interface Pin {
    id: number;
    row: number;
    x: number;
    y: number;
  }

  /** A curve with more key points than this on screen marks none. */
  const mostKeyPoints = 60;

  /** A curve as worked out for one frame. */
  interface Drawn {
    compiled: CompiledCurve;
    sample: CurveSample;
    dense: CurveSample[];
    keyPoints: Awaited<ReturnType<KeyPoints>> | undefined;
    strokes: Map<object, Stroke> | undefined;
  }

  /**
   * Each curve's key points on screen, once each per row: the halves of a
   * circle share their ends.
   */
  function keyPointsOnScreen(drawn: readonly Drawn[]): Marked[] {
    const marked: Marked[] = [];
    for (const { compiled, keyPoints } of drawn) {
      if (!keyPoints || keyPoints.length > mostKeyPoints) continue;
      const { curve, row } = compiled;
      for (const { t, v, exactT, exactV } of keyPoints) {
        const [x, y] = curve.along === "x" ? [t, v] : [v, t];
        const [exactX, exactY] =
          curve.along === "x" ? [exactT, exactV] : [exactV, exactT];
        if (Math.abs(toScreenY(y)) > 1e4 || Math.abs(toScreenX(x)) > 1e4) {
          continue;
        }
        if (!marked.some((m) => m.row === row && near(m, x, y, 1))) {
          marked.push({ row, x, y, exactX, exactY });
        }
      }
    }
    return marked;
  }

  /** Whether `m` is within `pixels` of (x, y) on screen. */
  const near = (m: Marked | Pin, x: number, y: number, pixels: number) =>
    Math.hypot(toScreenX(m.x) - toScreenX(x), toScreenY(m.y) - toScreenY(y)) <
    pixels;

  /** The key points drawn last, for clicking. */
  let marked: Marked[] = [];

  /**
   * The key points whose coordinates are shown, where each was last found.
   * Each is found again by its row and place as the view moves, and moved
   * to where it's found, so it follows a slider. One that isn't found, as
   * when it's off screen, stays, to show again when it's found.
   */
  let pinned: Pin[] = $state.raw([]);
  let nextPin = 0;

  /** The shown key points, with where each is on screen. */
  let labels: (Marked & { id: number; left: number; top: number })[] =
    $state.raw([]);

  /** A key point: a soft gray dot, darker when its coordinates show. */
  function drawKeyPoint(shapes: Shapes, { x, y }: Marked, shown: boolean) {
    shapes.disc([x - frame.x, y - frame.y, 0], {
      radius: shown ? 5 : 4.5,
      fill: shown ? colorOf("#3c3c3c", 0.6) : colorOf("#505050", 0.3),
    });
  }

  /** A dot at a point, with a white ring so it shows over curves. */
  function drawPoint(
    shapes: Shapes,
    { x, y, z = 0 }: Point & { z?: number },
    color: string,
  ) {
    const [ox, oy] = shapes.origin;
    shapes.disc([x - ox, y - oy, z], {
      radius: 5,
      fill: colorOf(color),
      stroke: { color: colorOf("#ffffff"), width: 1.5 },
    });
  }

  /** How many places along each side of a square a surface is sampled at. */
  const surfaceCount = 121;

  /**
   * A surface's heights over the ball, from the middle of the frame, on a
   * square grid with NaN beyond the ball, where nothing of it shows.
   */
  async function surfaceHeights(
    { surface, heightAt }: CompiledSurface,
    f: Frame,
  ): Promise<Float64Array> {
    const half = ballRadius(f) / f.scale;
    const middle = [f.x, f.y, 0];
    const axis = axisNames.indexOf(surface.axis);
    const [u, v] = acrossAxes(axis);
    const from = (i: number) => -half + (2 * half * i) / (surfaceCount - 1);
    const places: [number, number][] = [];
    const indices: number[] = [];
    // A step more than the ball, so no triangle in it is left out.
    const most = half + (3 * half) / (surfaceCount - 1);
    for (let i = 0; i < surfaceCount; i++) {
      for (let j = 0; j < surfaceCount; j++) {
        if (Math.hypot(from(i), from(j)) > most) continue;
        places.push([middle[u]! + from(i), middle[v]! + from(j)]);
        indices.push(i * surfaceCount + j);
      }
    }
    const found = await heightAt.each(places);
    const heights = new Float64Array(surfaceCount ** 2).fill(NaN);
    for (const [k, height] of found.entries()) {
      heights[indices[k]!] = height - middle[axis]!;
    }
    return heights;
  }

  // Immersed, a graph is worked out to beyond the fog around the camera: its
  // curves and regions in a wider, coarser frame, and its surfaces in patches,
  // each with cells twice as large as the last. All are at fixed places on the
  // graph, so nothing moves as the camera does, and little is worked out anew.

  /** How many patches it takes to reach past the fog. */
  const patchCount = 5;
  /** The size of the smallest cells, about 5 to 10 pixels. */
  const smallestCell = (scale: number) => 2 ** Math.ceil(Math.log2(5 / scale));

  /** The frame to work an immersed graph out for, around the camera. */
  function wideFrame(): Frame {
    const step = 32 * smallestCell(view.scale);
    const [x, y, z] = eyeOf({ ...view, width, height }, orbit).map(
      (at) => Math.round(at / step) * step,
    ) as [number, number, number];
    const coarser = 4;
    const size = Math.ceil((2 * (fogEnd + 320)) / coarser);
    const scale = view.scale / coarser;
    return { x, y, z, scale, width: size, height: size };
  }

  /** Each surface's patches of heights, by level, with where each one is. */
  const patchesKept = new WeakMap<
    CompiledSurface,
    Map<number, { key: string; heights: ArrayLike<number> }>
  >();

  /** A surface's heights around the middle of `f`, a wide frame. */
  async function surfacePatches(
    compiled: CompiledSurface,
    f: Frame,
  ): Promise<Patch[]> {
    const middle = [f.x, f.y, f.z];
    const axis = axisNames.indexOf(compiled.surface.axis);
    const across = acrossAxes(axis);
    const kept = patchesKept.get(compiled) ?? new Map();
    patchesKept.set(compiled, kept);
    return Promise.all(
      Array.from({ length: patchCount }, async (_, level) => {
        const step = smallestCell(view.scale) * 2 ** level;
        // On the next patch's larger grid, so the two meet.
        const corner = across.map(
          (a) =>
            (2 * Math.round(middle[a]! / (2 * step)) - landscapeCells / 2) *
            step,
        ) as [number, number];
        const key = [step, ...corner].join();
        let found = kept.get(level);
        if (found?.key !== key) {
          const places = Array.from(
            { length: patchSide ** 2 },
            (_, k): [number, number] => [
              corner[0] + (Math.floor(k / patchSide) - 1) * step,
              corner[1] + ((k % patchSide) - 1) * step,
            ],
          );
          found = { key, heights: await compiled.heightAt.each(places) };
          kept.set(level, found);
        }
        return {
          heights: Float64Array.from(
            found.heights as ArrayLike<number>,
            (height: number) => height - middle[axis]!,
          ),
          step,
          corner: across.map((a, k) => corner[k]! - middle[a]!) as [
            number,
            number,
          ],
        };
      }),
    );
  }

  /**
   * How far from the middle of the view the surfaces drawn reach, or
   * undefined when that's past the fog.
   */
  let surfacesReach: "ball" | undefined = "ball";

  /** Whether each row with surfaces drawn has any of them in view. */
  let surfacesInView = new Map<number, boolean>();

  /** Finds the rows with none of what they draw in view, in 3D. */
  function findOutOfView() {
    const found = new Map(shownDimension === 3 ? surfacesInView : []);
    if (shownDimension === 3) {
      const radius = ballRadius(frame) / frame.scale;
      for (const { point, row } of spacePoints) {
        const [x, y] = [point.x - frame.x, point.y - frame.y];
        const near = Math.hypot(x, y, point.z) < radius;
        found.set(row, near || found.get(row) === true);
      }
    }
    const rows = [...found].flatMap(([row, inView]) => (inView ? [] : [row]));
    // Immersed, what's out of view is a turn or a flight away.
    const shown = immersive ? [] : rows;
    if (shown.join() !== outOfView.join()) outOfView = shown;
  }

  /** Whether a curve is an equation's, which sweeps out a surface in 3D. */
  const sweeps = ({ boundary, flat }: Curve) => !boundary && !flat;

  /** The surfaces of a 3D graph, for frame `f`. */
  function drawSpace(
    f: Frame,
    drawn: readonly Drawn[],
    surfacesDrawn: readonly {
      compiled: CompiledSurface;
      heights: Float64Array | Patch[];
    }[],
    wide: boolean,
  ) {
    const shapes = new Shapes([f.x, f.y, f.z], f.scale);
    const half = (wide ? f.width / 2 : ballRadius(f)) / f.scale;
    const inView = new Map<number, boolean>();
    const note = (row: number, isInView: boolean) =>
      inView.set(row, isInView || inView.get(row) === true);
    for (const { compiled: c, sample } of drawn) {
      // What's drawn in the plane or as a shimmer isn't looked for, so its row
      // counts as in view.
      note(c.row, !sweeps(c.curve) || c.dense.length > 0);
      if (!sweeps(c.curve)) continue;
      for (const piece of sample.pieces) {
        for (const part of nearFrame(piece, c.curve.along)) {
          shapes.meshes.push(sheet(part, half, colorOf(c.color)));
          note(c.row, distanceTo(part) < half);
        }
      }
    }
    for (const { compiled: c, heights } of surfacesDrawn) {
      const axis = axisNames.indexOf(c.surface.axis);
      const style = {
        color: colorOf(c.color),
        chart: c.surface.shared ? axis : undefined,
        levels: axis !== 2 || c.surface.shared,
      };
      if (Array.isArray(heights)) {
        shapes.meshes.push(landscape(heights, axis, style));
        continue;
      }
      note(c.row, distanceToField(heights, surfaceCount, half) < half);
      shapes.meshes.push(heightField(heights, surfaceCount, half, axis, style));
    }
    layers!.space.set(shapes);
    surfacesReach = wide ? undefined : "ball";
    surfacesInView = inView;
  }

  /** The lines of a number line's arrowhead at its end, as offsets. */
  const arrow = [
    [-9, 6],
    [0, 0],
    [-9, -6],
  ] as const;

  /** Each row's set of numbers on the number line, for frame `f`. */
  function drawLine(f: Frame) {
    const shapes = new Shapes([f.x, 0, 0], f.scale);
    const half = f.width / 2 / f.scale;
    const place = (x: number, lane: number, px = 0, py = 0) =>
      [x - f.x + px / f.scale, 0, (lane * 18 + py) / f.scale] as [
        number,
        number,
        number,
      ];
    // Rows with intervals are stacked up from the line, so none hides
    // another. Rows of only points are on the line itself.
    let lanes = 0;
    for (const { set, color } of lines) {
      const intervals: [number, number, boolean, boolean][] = [];
      const numbers: number[] = [];
      const collect = (part: Node) => {
        if (part.kind === "apply" && part.operator === "union") {
          part.args.forEach(collect);
        } else if (part.kind === "interval") {
          const [lower, upper] = [part.lower, part.upper].map((end) =>
            evaluateFloat(end, scope),
          ) as [number, number];
          intervals.push([lower, upper, part.lowerClosed, part.upperClosed]);
        } else if (part.kind === "constant" && part.name === "reals") {
          intervals.push([-Infinity, Infinity, false, false]);
        } else {
          const found = elementsBetween(part, scope, f.x - half, f.x + half);
          // Too close together to tell apart, they'd only be a smear.
          if (found && found.length < f.width / 4) {
            numbers.push(...found.map(({ at }) => at));
          }
        }
      };
      collect(set);
      const lane = intervals.length > 0 ? lanes++ : 0;
      const style = { color: colorOf(color), width: 5 };
      const [left, right] = [f.x - half, f.x + half];
      for (const [lower, upper] of intervals) {
        if (upper < left || lower > right) continue;
        const ends = [Math.max(lower, left), Math.min(upper, right)] as const;
        shapes.line([place(ends[0], lane), place(ends[1], lane)], style);
        for (const [end, edge, way] of [
          [lower, left, -1],
          [upper, right, 1],
        ] as const) {
          if (Number.isFinite(end)) continue;
          shapes.line(
            arrow.map(([px, py]) => place(edge, lane, way * (px - 3), py)),
            { ...style, width: 3 },
          );
        }
      }
      const dot = (x: number, closed: boolean) =>
        shapes.disc(place(x, lane), {
          radius: 6,
          fill: colorOf(closed ? color : "#ffffff"),
          stroke: { color: colorOf(color), width: 2.5 },
        });
      for (const [lower, upper, lowerClosed, upperClosed] of intervals) {
        if (Number.isFinite(lower)) dot(lower, lowerClosed);
        if (Number.isFinite(upper)) dot(upper, upperClosed);
      }
      for (const x of numbers) dot(x, true);
    }
    layers!.line.set(shapes);
  }

  /** What dense curves and regions shimmer with, as last worked out. */
  let shimmering: {
    frame: Frame;
    lines: ShimmerLine[];
    regions: ShimmerRegion[];
  } = $state.raw({ frame, lines: [], regions: [] });

  /** What fulfilled of `work`, leaving out what failed. */
  async function settled<T>(work: Promise<T>[]): Promise<T[]> {
    return (await Promise.allSettled(work)).flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
  }

  /** What the graph was last drawn from when immersed, to tell a change. */
  let wideDrawn: unknown[] | undefined;

  /** Works out all the graph shows, in the workers, then draws it. */
  async function render() {
    // The number line needs nothing from the workers, and shows no curves.
    if (!layers || width === 0 || dimension === 1) return;
    const inSpace = dimension === 3;
    const wide = inSpace && immersive;
    // What's drawn far off stays until the camera is out of the fog.
    if (!wide && surfacesReach === undefined && pose.immersion > 0) return;
    const f = wide ? wideFrame() : { ...view, z: 0, width, height };
    // Flying needs nothing new until it's far enough for a new wide frame.
    const now = [
      compiled,
      compiledRegions,
      compiledSurfaces,
      JSON.stringify(f),
    ];
    if (wide && now.every((part, i) => part === wideDrawn?.[i])) return;
    // What's dense shimmers only in a frame the size of the screen.
    const denseFrame = wide ? { ...view, z: 0, width, height } : f;
    const surfacesNow = compiledSurfaces;
    const curvesNow = compiled;
    const regionsNow = compiledRegions;
    const [drawn, regionsDrawn, surfacesDrawn] = await Promise.all([
      settled(
        curvesNow.map(async (c): Promise<Drawn> => {
          const along = c.curve.along;
          const [from, to] = onScreenRange(f, along);
          const [denseFrom, denseTo] = onScreenRange(denseFrame, along);
          const [sample, dense, keyPoints] = await Promise.all([
            c.sample ? c.sample(from, to, 0.5 / f.scale) : noSample,
            Promise.all(
              c.dense.map((s) => s(denseFrom, denseTo, 0.5 / denseFrame.scale)),
            ),
            wide ? undefined : c.keyPoints?.(from, to, 1 / f.scale),
          ]);
          const strokes =
            c.boundary && (await boundaryStrokes(c.boundary, sample, along, f));
          return { compiled: c, sample, dense, keyPoints, strokes };
        }),
      ),
      settled(
        regionsNow.map(async (r) => {
          const [fill, dense] = await Promise.all([
            regionFill(r, f),
            denseRegion(r, denseFrame),
          ]);
          return { compiled: r, fill, dense };
        }),
      ),
      settled(
        (inSpace ? surfacesNow : []).map(async (s) => ({
          compiled: s,
          heights: await (wide ? surfacePatches(s, f) : surfaceHeights(s, f)),
        })),
      ),
    ]);
    // Compiled again meanwhile: this is out of date, and another is coming.
    if (curvesNow !== compiled || regionsNow !== compiledRegions) return;
    // Nor is it wanted if the camera has set off out of the fog, or into it.
    if (wide !== (dimension === 3 && immersive)) return;
    draw(f, drawn, regionsDrawn, denseFrame);
    if (inSpace && surfacesNow === compiledSurfaces) {
      frame = f;
      drawSpace(f, drawn, surfacesDrawn, wide);
      wideDrawn = wide ? now : undefined;
    }
    compose();
  }

  /** The view the shimmer was last drawn for. */
  let shimmerFrame: Frame | undefined;
  /** The key points whose coordinates show, as last found. */
  let shownMarks: (Marked & { id: number })[] = [];

  /**
   * Draws the regions and curves worked out for `f`. As the view moves they
   * stay where they are on the graph, until the drawing of the new view is
   * ready.
   */
  function draw(
    f: Frame,
    drawn: readonly Drawn[],
    regionsDrawn: readonly {
      compiled: CompiledRegion;
      fill: Stretch[];
      dense: ShimmerRegion | undefined;
    }[],
    denseFrame: Frame,
  ) {
    frame = f;
    const shapes = new Shapes([f.x, f.y, 0], f.scale);
    const swept = new Shapes([f.x, f.y, 0], f.scale);
    const shapesOf = (c: CompiledCurve) => (sweeps(c.curve) ? swept : shapes);
    for (const { compiled: region, fill } of regionsDrawn) {
      const along = region.region.along;
      const color = colorOf(region.color, 0.25);
      const x = (px: number) => (px - f.width / 2) / f.scale;
      const y = (py: number) => (f.height / 2 - py) / f.scale;
      for (const { p, from, to } of fill) {
        if (along === "x") {
          shapes.rectangle(x(p), y(from), x(p + 1), y(to), color);
        } else shapes.rectangle(x(from), y(p), x(to), y(p + 1), color);
      }
    }
    for (const { compiled: c, sample, dense } of drawn) {
      drawAsymptotes(shapesOf(c), sample, c.curve.along);
      for (const d of dense) drawAsymptotes(shapes, d, c.curve.along);
    }
    for (const { compiled: c, sample, strokes } of drawn) {
      drawCurve(shapesOf(c), c.curve, sample, c.color, strokes);
    }
    for (const { compiled: c, sample } of drawn) {
      const joined = (px: number, py: number) =>
        drawn.some(
          (other) =>
            other.sample !== sample &&
            other.compiled.row === c.row &&
            other.sample.dots.some((dot) => {
              const [qx, qy] = onScreen(dot, other.compiled.curve.along);
              return Math.hypot(px - qx, py - qy) < 1;
            }),
        );
      drawMarks(shapesOf(c), sample, c.curve.along, c.color, joined);
    }
    layers!.plane.set(shapes);
    layers!.curves.set(swept);
    marked = keyPointsOnScreen(drawn);
    shownMarks = pinned.flatMap((pin) => {
      const found = marked
        .filter((m) => m.row === pin.row && near(m, pin.x, pin.y, 6))
        .sort(
          (a, b) =>
            Math.hypot(a.x - pin.x, a.y - pin.y) -
            Math.hypot(b.x - pin.x, b.y - pin.y),
        )[0];
      if (!found) return [];
      // Mutated in place, not reassigned, so this doesn't draw again.
      pin.x = found.x;
      pin.y = found.y;
      return [{ ...found, id: pin.id }];
    });
    const denseRegions = regionsDrawn.flatMap(({ compiled: r, dense }) =>
      dense ? [{ relation: r.region.relation, drawn: dense }] : [],
    );
    frame = shimmerFrame = denseFrame;
    shimmering = {
      frame: denseFrame,
      lines: denseLines(drawn, denseRegions),
      regions: denseRegions.map((r) => r.drawn),
    };
  }

  /** Where the camera is now. */
  let pose: Pose = poseOf(2, defaultOrbit);
  /** The camera's move under way: where it set out from, and when. */
  let move: { from: Pose; since: number; swing: number } | undefined;
  let shownDimension: Dimension = 2;
  let shownImmersive = false;

  /** How long the camera takes to move between dimensions, in ms. */
  const moveTime = 1100;

  // A new dimension sets the camera moving from wherever it is, as going in
  // among a 3D graph or out again does.
  $effect(() => {
    const to = dimension;
    const immersed = to === 3 && immersive;
    untrack(() => {
      if (to === shownDimension && immersed === shownImmersive) return;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      // Between 1D and 2D, neither with perspective, some on the way shows
      // the plane turning rather than shrinking.
      const swing = to !== 3 && shownDimension !== 3 ? 0.9 : 0;
      move = still
        ? undefined
        : { from: pose, since: performance.now(), swing };
      shownDimension = to;
      shownImmersive = immersed;
      if (!immersed) {
        immersive = false;
        release();
        view.z = 0;
      }
      compose();
      queueMicrotask(redraw);
    });
  });

  /** Moves the camera to where it is now. */
  function moveCamera() {
    const to = poseOf(shownDimension, orbit, shownImmersive, view.z);
    const t = move ? (performance.now() - move.since) / moveTime : 1;
    if (!move || t >= 1) {
      const outOfFog = pose.immersion > 0 && to.immersion === 0;
      move = undefined;
      pose = to;
      // What was drawn far off can be let go of.
      if (outOfFog) queueMicrotask(redraw);
      return;
    }
    const part = between(move.from, to, smoothstep(0, 1, t));
    const swing = move.swing * Math.sin(Math.PI * Math.max(t, 0)) ** 2;
    pose = {
      ...part,
      perspective: Math.min(part.perspective + swing, 1),
    };
  }

  let composing = 0;

  /** Shows the live view in the next frame. */
  function compose() {
    if (composing || destroyed) return;
    composing = requestAnimationFrame((now) => {
      composing = 0;
      const flying = fly(now);
      moveCamera();
      show();
      if (move || flying) compose();
    });
  }

  /**
   * The canvas for the live view, at once: the grid and axes, what was last
   * drawn, where it is from the camera now, and on top the key points,
   * points and labels, which need no math to place.
   */
  function show() {
    if (!renderer || !layers || width === 0) return;
    frame = { ...view, z: pose.z, width, height };
    const ratio = window.devicePixelRatio || 1;
    const camera = cameraOf(frame, pose);
    const { line, space } = pose;
    const grid = axes(camera, ratio);
    layers.axes.set(grid.shapes);

    const marks = new Shapes([frame.x, frame.y, 0], frame.scale);
    // Key points are for the plane alone.
    if (line === 0 && space === 0) {
      for (const m of marked) {
        const isShown = shownMarks.some((s) => s.x === m.x && s.y === m.y);
        drawKeyPoint(marks, m, isShown);
      }
    }
    for (const { point, color } of points) drawPoint(marks, point, color);
    if (shownDimension === 3) {
      for (const { point, color } of spacePoints) {
        // A line down to the plane shows where in space the point is.
        const [x, y] = [point.x - frame.x, point.y - frame.y];
        marks.line(
          [
            [x, y, 0],
            [x, y, point.z],
          ],
          { color: colorOf(color, 0.6), width: 1.5, dash: [4, 4] },
        );
        drawPoint(marks, point, color);
      }
    }
    layers.marks.set(marks);
    findOutOfView();
    if (shownDimension === 1) drawLine(frame);

    const plane = 1 - smoothstep(0.55, 1, line);
    const flat = { opacity: plane, clipped: true };
    renderer.draw(
      camera,
      [
        { layer: layers.axes, opacity: 1 },
        { layer: layers.plane, ...flat },
        // Gone by the time the surfaces they sweep out are all there.
        {
          layer: layers.curves,
          ...flat,
          opacity: plane * (1 - smoothstep(0.05, 0.8, space)),
        },
        { layer: layers.marks, ...flat, rise: space },
        {
          layer: layers.space,
          opacity: smoothstep(0.05, 0.8, space),
          rise: space,
          clipped: true,
          ...(surfacesReach && { reach: ballRadius(frame) / frame.scale }),
        },
        { layer: layers.line, opacity: smoothstep(0.55, 1, line) },
      ],
      majorStep(frame.scale),
      minorsIn(majorStep(frame.scale)),
      ratio,
    );
    if (fadeCovered(grid.labels)) compose();
    writeLabels(grid.labels, ratio);
    void findCovered(grid.labels);
    placeShimmer(camera, plane);
    labels =
      line === 0 && space === 0
        ? shownMarks.map((m) => ({
            ...m,
            left: toScreenX(m.x),
            top: toScreenY(m.y),
          }))
        : [];
  }

  /**
   * How much each of the axes' labels shows for the surfaces in front of it,
   * by what it labels, and how much it should, which it fades to.
   */
  let uncovered = new Map<string, { shown: number; to: number }>();
  let fadedAt = 0;
  /** Whether the view has changed since the labels were last looked for. */
  let lookAgain = false;
  let looking = false;

  /** Fades the labels surfaces hide. Whether any is still fading. */
  function fadeCovered(labels: readonly Label[]): boolean {
    const now = performance.now();
    const eased = 1 - Math.exp(-Math.min(now - fadedAt, 50) / 70);
    fadedAt = now;
    let fading = false;
    const next: typeof uncovered = new Map();
    for (const { of } of labels) {
      // The plane's labels are all in view, and a new one in space isn't
      // shown until it's known to be.
      const flat = pose.space === 0;
      const label = uncovered.get(of) ?? { shown: 0, to: 0 };
      if (flat) label.shown = label.to = 1;
      const left = label.to - label.shown;
      label.shown =
        Math.abs(left) < 0.02 ? label.to : label.shown + left * eased;
      if (label.shown !== label.to) fading = true;
      next.set(of, label);
    }
    uncovered = next;
    return fading;
  }

  /** Finds which labels surfaces hide in the view just drawn. */
  async function findCovered(labels: readonly Label[]) {
    if (!renderer || pose.space === 0) return;
    if (looking) {
      lookAgain = true;
      return;
    }
    looking = true;
    lookAgain = false;
    const found = await renderer.visible(labels.map(({ at }) => at));
    looking = false;
    if (!found) return;
    let changed = false;
    for (const [i, { of }] of labels.entries()) {
      const label = uncovered.get(of);
      if (!label || found[i] === undefined) continue;
      const to = smoothstep(0.3, 0.7, found[i]);
      if (to !== label.to) changed = true;
      label.to = to;
    }
    if (changed || lookAgain) compose();
  }

  /** Writes the axes' numbers and names over the graph. */
  function writeLabels(labels: readonly Label[], ratio: number) {
    if (!labelCanvas) return;
    const ctx = fitCanvas(labelCanvas, width, height, ratio);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const { text, x, y, opacity: most, axis, of } of labels) {
      const opacity = most * (uncovered.get(of)?.shown ?? 1);
      if (opacity < 0.01) continue;
      ctx.globalAlpha = opacity;
      ctx.fillStyle = axis ? "#222" : "#555";
      ctx.font = axis
        ? "italic 600 16px 'STIX Two Text', Georgia, serif"
        : "12px system-ui, sans-serif";
      // Surfaces can be behind a number in space, so it has a light outline.
      if (pose.space > 0) {
        ctx.globalAlpha = opacity * pose.space;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
        ctx.lineWidth = 3;
        ctx.lineJoin = "round";
        ctx.strokeText(text, x, y);
        ctx.globalAlpha = opacity;
      }
      ctx.fillText(text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Lays the shimmer's canvas on the plane as the camera sees it, kept to
   * what's drawn of the plane.
   */
  function placeShimmer(camera: Camera, opacity: number) {
    if (!shimmerCanvas || !shimmerFrame) return;
    const f = shimmerFrame;
    const at = (px: number, py: number) =>
      camera.homogeneous([
        graphX(f, px) - camera.frame.x,
        graphY(f, py) - camera.frame.y,
        -camera.frame.z,
      ]);
    // Linear in the canvas's own pixels, as a CSS matrix is.
    const corner = at(0, 0);
    const [right, down] = [at(1, 0), at(0, 1)].map((p) =>
      p.map((value, i) => value - corner[i]!),
    ) as [number[], number[]];
    const { style } = shimmerCanvas;
    style.visibility = opacity > 0 ? "visible" : "hidden";
    style.opacity = String(opacity);
    style.transformOrigin = "0 0";
    style.transform = `matrix3d(${[
      ...[right[0], right[1], 0, right[2]],
      ...[down[0], down[1], 0, down[2]],
      ...[0, 0, 1, 0],
      ...[corner[0], corner[1], 0, corner[2]],
    ].join()})`;
    // It fades as the plane does, in a circle where the ball meets it. It
    // goes no further than the screen when the camera is immersed.
    const { x, y } = camera.frame;
    const most = Math.min(f.width, f.height) / 2 / camera.radius / f.scale;
    const part = camera.pose.immersion > 0 ? Math.min(most, 1) : 1;
    const [from, to] = [camera.fadeStart, camera.radius].map(
      (radius) => `${radius * part * f.scale}px`,
    );
    style.maskImage =
      camera.pose.space > 0
        ? `radial-gradient(circle at ${screenX(f, x)}px ${screenY(f, y)}px, #000 ${from}, transparent ${to})`
        : "";
  }

  /** Whether a drawing is under way, and whether another is wanted after. */
  let rendering = false;
  let again = false;

  /** Draws the latest view, after the drawing under way if there is one. */
  function redraw() {
    if (rendering) {
      again = true;
      return;
    }
    rendering = true;
    void (async () => {
      try {
        do {
          again = false;
          await render();
        } while (again);
      } finally {
        rendering = false;
      }
    })();
  }

  // A pan or zoom shows at once, from the last drawing, and asks the workers
  // for a drawing of the new view.
  $effect(() => {
    (void view.x,
      view.y,
      view.z,
      view.scale,
      width,
      height,
      canvas,
      shimmerCanvas);
    (void points, spacePoints, lines, labelCanvas);
    compose();
    // After this effect, so what the drawing sets isn't read by it.
    queueMicrotask(redraw);
  });

  // Turning a 3D graph needs nothing new worked out.
  $effect(() => {
    (void orbit.turn, orbit.tilt);
    compose();
  });

  /** What each key does while the mouse is captured: right, forward and up. */
  const flights: Record<string, Vec3> = {
    KeyW: [0, 1, 0],
    ArrowUp: [0, 1, 0],
    KeyS: [0, -1, 0],
    ArrowDown: [0, -1, 0],
    KeyA: [-1, 0, 0],
    ArrowLeft: [-1, 0, 0],
    KeyD: [1, 0, 0],
    ArrowRight: [1, 0, 0],
    KeyE: [0, 0, 1],
    Space: [0, 0, 1],
    KeyQ: [0, 0, -1],
    ShiftLeft: [0, 0, -1],
    ShiftRight: [0, 0, -1],
  };
  /** How fast the camera flies, in pixels at the middle's scale a second. */
  const flightSpeed = 450;
  /** The flying keys held down, by their place on the keyboard, since when. */
  const keysDown = new Map<string, number>();
  /** How long a press counts for at least, so a tap moves a little, in ms. */
  const shortestPress = 100;
  /** Whether it's going faster, from a double tap forward until let go. */
  let fast = false;
  /** The longest from one tap to the next in a double tap, in ms. */
  const doubleTap = 300;
  let forwardAt = -Infinity;
  const isForward = (code: string) => code === "KeyW" || code === "ArrowUp";
  /** In pixels a second along each axis. */
  let velocity: [number, number, number] = [0, 0, 0];
  let flownAt = 0;

  /** Flies on for the time since the last frame. Whether it's still going. */
  function fly(now: number): boolean {
    const passed = Math.min((now - flownAt) / 1000, 0.05);
    flownAt = now;
    if (!shownImmersive) return false;
    const { right, toCamera } = directionsOf(orbit);
    const wanted = [0, 0, 0];
    for (const key of keysDown.keys()) {
      const [across, forward, up] = flights[key]!;
      for (let i = 0; i < 3; i++) {
        wanted[i]! += across * right[i]! - forward * toCamera[i]!;
      }
      wanted[2]! += up;
    }
    const size = Math.hypot(...wanted);
    const speed = size > 0 ? (flightSpeed * (fast ? 4 : 1)) / size : 0;
    // It speeds up and slows down over about a fifth of a second.
    const eased = 1 - Math.exp(-passed * 12);
    velocity = velocity.map(
      (v, i) => v + (wanted[i]! * speed - v) * eased,
    ) as typeof velocity;
    if (keysDown.size === 0 && Math.hypot(...velocity) < 3) {
      velocity = [0, 0, 0];
      return false;
    }
    view.x += (velocity[0] * passed) / view.scale;
    view.y += (velocity[1] * passed) / view.scale;
    view.z += (velocity[2] * passed) / view.scale;
    return true;
  }

  function keydown(event: KeyboardEvent) {
    if (!captured || !(event.code in flights)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTyping(event.target as HTMLElement)) return;
    event.preventDefault();
    if (isForward(event.code) && !event.repeat) {
      const now = performance.now();
      fast = now - forwardAt < doubleTap;
      forwardAt = now;
    }
    if (keysDown.size === 0) flownAt = performance.now();
    if (!event.repeat) keysDown.set(event.code, performance.now());
    compose();
  }
  function keyup(event: KeyboardEvent) {
    if (isForward(event.code)) fast = false;
    const since = keysDown.get(event.code);
    if (since !== undefined) {
      const left = shortestPress - (performance.now() - since);
      // Unless it's been pressed again by then.
      const release = () => {
        if (keysDown.get(event.code) === since) keysDown.delete(event.code);
      };
      if (left > 0) setTimeout(release, left);
      else release();
    }
    // A Mac doesn't tell of keys let go while Command is held.
    if (event.key === "Meta") keysDown.clear();
  }
  const isTyping = (target: HTMLElement) =>
    target.isContentEditable || target.matches("input, textarea, select");

  // New curves, regions or surfaces, or a key point shown or hidden, draw again.
  $effect(() => {
    (void compiled, compiledRegions, compiledSurfaces, pinned);
    queueMicrotask(redraw);
  });

  /**
   * Each dense curve's pieces on screen, as polylines, each that bounds one
   * of `regions` (by its relation) linked to it and the branch it bounds.
   */
  function denseLines(
    drawn: readonly Drawn[],
    regions: readonly { relation: Node }[],
  ): ShimmerLine[] {
    const lines: ShimmerLine[] = [];
    for (const { compiled: c, dense } of drawn) {
      const { curve, color } = c;
      const region = regions.findIndex((r) => r.relation === curve.boundary);
      for (const [branch, sample] of dense.entries()) {
        for (const piece of sample.pieces) {
          const points: [number, number][] = [];
          for (const { t, v } of piece) {
            if (Number.isNaN(v)) continue;
            const p = curve.along === "x" ? toScreenX(t) : toScreenY(t);
            const q = across(v, curve.along);
            points.push(curve.along === "x" ? [p, q] : [q, p]);
          }
          lines.push({
            points,
            color,
            ...(region >= 0 && { bounds: { region, branch } }),
          });
        }
      }
    }
    return lines;
  }

  // Dense curves shimmer on a canvas of their own, redrawn as the view
  // moves.
  $effect(() => {
    if (!shimmerCanvas || shimmering.frame.width === 0) return;
    const { frame: f, lines, regions } = shimmering;
    return shimmer(shimmerCanvas, f.width, f.height, lines, regions);
  });

  let dragFrom:
    | {
        px: number;
        py: number;
        x: number;
        y: number;
        turn: number;
        tilt: number;
        /** Whether it turns the graph or moves it. */
        does: "turn" | "move";
      }
    | undefined;
  /** Whether the pointer has moved far enough since it went down to drag. */
  let dragged = false;

  /** The key point drawn nearest the pointer, within reach of a click. */
  function keyPointAt(event: PointerEvent): Marked | undefined {
    if (dimension !== 2) return undefined;
    const rect = canvas!.getBoundingClientRect();
    const [x, y] = [
      toGraphX(event.clientX - rect.left),
      toGraphY(event.clientY - rect.top),
    ];
    return marked
      .filter((m) => near(m, x, y, 10))
      .sort(
        (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
      )[0];
  }

  /** How far moving the mouse a pixel turns the camera, in radians. */
  const lookPerPixel = 0.0025;

  /** Whether the browser just wouldn't let the mouse be captured. */
  let refused = $state(false);
  /** How long to say so for, in ms. */
  const refusedTime = 6000;

  $effect(() => {
    const changed = () => {
      captured = !!canvas && document.pointerLockElement === canvas;
      if (!captured) {
        // The camera stops at once.
        keysDown.clear();
        fast = false;
        velocity = [0, 0, 0];
        return;
      }
      refused = false;
      // So that keys fly, rather than going to what was clicked or typed in.
      canvas!.focus({ preventScroll: true });
    };
    // As when it's too soon after Esc, or the page isn't allowed to.
    const failed = () => (refused = true);
    document.addEventListener("pointerlockchange", changed);
    document.addEventListener("pointerlockerror", failed);
    return () => {
      document.removeEventListener("pointerlockchange", changed);
      document.removeEventListener("pointerlockerror", failed);
    };
  });
  $effect(() => {
    if (!refused) return;
    const timer = setTimeout(() => (refused = false), refusedTime);
    return () => clearTimeout(timer);
  });

  /** Captures the mouse, if the browser lets it be. */
  function capture() {
    if (!canvas!.requestPointerLock) {
      refused = true;
      return;
    }
    // Some browsers return a promise too, but all send the events.
    Promise.resolve(canvas!.requestPointerLock()).catch(() => undefined);
  }
  function release() {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  /** Turns the graph to these angles, or the camera when immersed. */
  function turnTo(turn: number, tilt: number) {
    const turned = {
      turn: turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI)),
      tilt: Math.min(Math.max(tilt, 0), Math.PI),
    };
    if (immersive) {
      // The camera stays where it is, and the middle of its view moves.
      const now = { ...view, width, height };
      Object.assign(view, middleFrom(eyeOf(now, orbit), now, turned));
    }
    orbit = turned;
  }

  function pointerdown(event: PointerEvent) {
    if (immersive) return;
    canvas!.setPointerCapture(event.pointerId);
    dragFrom = {
      px: event.clientX,
      py: event.clientY,
      x: view.x,
      y: view.y,
      turn: orbit.turn,
      tilt: orbit.tilt,
      does: dimension !== 3 || event.shiftKey ? "move" : "turn",
    };
    dragged = false;
  }
  function pointermove(event: PointerEvent) {
    if (immersive) {
      canvas!.style.cursor = "pointer";
      if (!captured) return;
      turnTo(
        orbit.turn + event.movementX * lookPerPixel,
        orbit.tilt - event.movementY * lookPerPixel,
      );
      return;
    }
    if (!dragFrom) {
      canvas!.style.cursor = keyPointAt(event) ? "pointer" : "";
      return;
    }
    const moved = Math.hypot(
      event.clientX - dragFrom.px,
      event.clientY - dragFrom.py,
    );
    if (moved > 3) dragged = true;
    if (!dragged) return;
    const [dx, dy] = [event.clientX - dragFrom.px, event.clientY - dragFrom.py];
    if (dragFrom.does === "turn") {
      turnTo(dragFrom.turn + dx * 0.008, dragFrom.tilt - dy * 0.008);
      return;
    }
    if (dimension === 1) {
      view.x = dragFrom.x - dx / view.scale;
      return;
    }
    // In 3D the plane moves the way it lies on screen.
    const turn = dimension === 3 ? orbit.turn : 0;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    view.x = dragFrom.x - (dx * cos - dy * sin) / view.scale;
    view.y = dragFrom.y + (dx * sin + dy * cos) / view.scale;
  }
  /** Ends a drag, or shows or hides a clicked key point's coordinates. */
  function pointerup(event: PointerEvent) {
    const clicked = dragFrom && !dragged;
    dragFrom = undefined;
    if (!clicked) return;
    const hit = keyPointAt(event);
    if (!hit) return;
    const pin = pinned.find(
      (p) => p.row === hit.row && near(p, hit.x, hit.y, 1),
    );
    pinned = pin
      ? pinned.filter((p) => p !== pin)
      : [...pinned, { id: nextPin++, row: hit.row, x: hit.x, y: hit.y }];
  }
  function pointercancel() {
    dragFrom = undefined;
  }

  /**
   * Zooms by `factor`, keeping the graph point under (px, py) in place, or in
   * 3D the middle of the ball.
   */
  function zoom(factor: number, px = width / 2, py = height / 2) {
    if (dimension === 3) px = width / 2;
    if (dimension !== 2) py = height / 2;
    const now = { ...view, width, height };
    const [x, y] = [graphX(now, px), graphY(now, py)];
    const scale = Math.min(Math.max(view.scale * factor, 1e-3), 1e6);
    view = {
      ...view,
      scale,
      x: x - (px - width / 2) / scale,
      y: y + (py - height / 2) / scale,
    };
  }
  function reset() {
    view = { x: 0, y: 0, z: 0, scale: 50 };
    orbit = { ...defaultOrbit };
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    if (immersive && !captured) return;
    const rect = canvas!.getBoundingClientRect();
    zoom(
      Math.exp(-event.deltaY * 0.002),
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
  }
</script>

<svelte:window
  onkeydown={keydown}
  onkeyup={keyup}
  onblur={() => keysDown.clear()}
/>

<div class="graph" bind:clientWidth={width} bind:clientHeight={height}>
  <canvas
    bind:this={canvas}
    tabindex="-1"
    style:width="{width}px"
    style:height="{height}px"
    onpointerdown={pointerdown}
    onpointermove={pointermove}
    onpointerup={pointerup}
    onpointercancel={pointercancel}
    onclick={() => {
      if (immersive && !captured) capture();
    }}
    onwheel={wheel}
  ></canvas>
  <canvas
    class="over"
    bind:this={shimmerCanvas}
    style:width="{width}px"
    style:height="{height}px"
    aria-hidden="true"
  ></canvas>
  <canvas
    class="over"
    bind:this={labelCanvas}
    style:width="{width}px"
    style:height="{height}px"
    aria-hidden="true"
  ></canvas>
  {#if unsupported}
    <p class="unsupported">
      This graph is drawn with WebGPU, which isn't available here. It needs a
      browser with WebGPU, and a page served over HTTPS or from localhost.
    </p>
  {/if}
  {#each labels as label (label.id)}
    <KeyPointLabel
      x={label.x}
      y={label.y}
      exactX={label.exactX}
      exactY={label.exactY}
      left={label.left}
      top={label.top}
    />
  {/each}
  {#if dimension === 3 && immersive}
    {#if captured}<div class="aim"></div>{/if}
    <p class="hint" role="status">
      {#if captured}
        Move the mouse to look around. <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd>
        <kbd>D</kbd> or arrow keys to fly, <kbd>Space</kbd> up,
        <kbd>Shift</kbd> down. Double-tap <kbd>W</kbd> to go faster, scroll to
        zoom. <kbd>Esc</kbd> to release the mouse.
      {:else if refused}
        The browser didn't let the mouse be captured. If you just pressed
        <kbd>Esc</kbd>, wait a moment and click the graph again.
      {:else}
        Click the graph to look around and fly.
      {/if}
    </p>
  {/if}
  <div class="controls">
    <fieldset class="dimensions">
      <legend>Dimensions</legend>
      {#each [1, 2, 3] as const as choice (choice)}
        <label>
          <input type="radio" value={choice} bind:group={dimension} />
          {choice}D
        </label>
      {/each}
    </fieldset>
    {#if dimension === 3}
      <fieldset class="dimensions">
        <legend>View from</legend>
        {#each [[false, "Snow globe"], [true, "Immersive"]] as const as [value, name] (name)}
          <label>
            <input
              type="radio"
              name="view-from"
              {value}
              bind:group={immersive}
              onchange={() => {
                if (value) capture();
              }}
            />
            {name}
          </label>
        {/each}
      </fieldset>
    {/if}
    <button aria-label="Zoom in" disabled={immersive} onclick={() => zoom(1.5)}
      >+</button
    >
    <button
      aria-label="Zoom out"
      disabled={immersive}
      onclick={() => zoom(1 / 1.5)}>−</button
    >
    <button aria-label="Reset view" disabled={immersive} onclick={reset}
      >⌂</button
    >
  </div>
</div>

<style>
  .graph {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
  }
  canvas {
    display: block;
    outline: none;
    touch-action: none;
    cursor: grab;
  }
  canvas:active {
    cursor: grabbing;
  }
  .over {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .controls {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.25rem;
  }
  .dimensions {
    display: flex;
    margin: 0 0 0.25rem;
    padding: 0.125rem;
    border: 1px solid #ccc;
    border-radius: 0.5rem;
    background: #f1f1f1;
  }
  .dimensions legend,
  .dimensions input {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .dimensions label {
    position: relative;
    padding: 0.3rem 0.75rem;
    border-radius: 0.375rem;
    font-size: 0.85rem;
    color: #555;
    cursor: pointer;
  }
  .dimensions label:has(:checked) {
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
    color: #111;
  }
  .dimensions label:has(:focus-visible) {
    outline: 2px solid #2d70b3;
    outline-offset: 1px;
  }
  .unsupported {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    margin: 0;
    padding: 2rem;
    background: #fff;
    text-align: center;
    color: #555;
  }
  /* Where the camera is headed, while there's no pointer. */
  .aim {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 6px;
    height: 6px;
    border: 1.5px solid #fff;
    border-radius: 50%;
    background: #333;
    translate: -50% -50%;
    pointer-events: none;
  }
  .hint {
    position: absolute;
    bottom: 0.75rem;
    left: 0.75rem;
    margin: 0;
    padding: 0.4rem 0.6rem;
    border-radius: 0.375rem;
    background: rgba(255, 255, 255, 0.75);
    font-size: 0.8rem;
    color: #444;
    pointer-events: none;
  }
  .hint kbd {
    padding: 0 0.25rem;
    border: 1px solid #bbb;
    border-radius: 0.2rem;
    background: #fff;
    font: inherit;
  }
  .controls button {
    width: 2rem;
    height: 2rem;
    border: 1px solid #ccc;
    border-radius: 0.375rem;
    background: #fff;
    font-size: 1rem;
    cursor: pointer;
  }
  .controls button:disabled {
    color: #bbb;
    cursor: default;
  }
  .controls button:hover:enabled {
    background: #f4f4f4;
  }
</style>
