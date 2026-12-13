<script lang="ts">
  // The graph: a grid and axes, shaded regions, each curve sampled twice per
  // pixel with compute's `compileCurve` (which also finds its holes, ends and
  // asymptotes), and points. Drag to pan, scroll to zoom. Curves that are
  // dense with points, as (−2)^x is on 2^x and −2^x, shimmer on a canvas of
  // their own above the graph. Each curve's key points (where it crosses an
  // axis or turns) are gray dots, which show their coordinates when clicked.
  //
  // The math runs in web workers, through compute's client: each curve and
  // region is compiled there once, and each view asks the compiled
  // functions for what it needs, a batch at a time, then draws. One view is
  // drawn at a time, with the latest asked for next, so the page never waits
  // on the math, and math that runs on too long is stopped: what it was for
  // isn't drawn.
  import type { CurveSample, Scope } from "@math-libraries/compute";
  import type { ComputeClient } from "@math-libraries/compute/client";
  import type { Node } from "@math-libraries/structs";
  import { onDestroy, untrack } from "svelte";
  import {
    fitCanvas,
    shimmer,
    type ShimmerLine,
    type RayEnd,
    type ShimmerRay,
    type ShimmerRegion,
  } from "../shimmer";
  import { graphCompute } from "./compute";
  import type { Curve, Point, Region } from "./interpret";
  import KeyPointLabel from "./KeyPointLabel.svelte";

  interface Props {
    regions: readonly { region: Region; color: string }[];
    /**
     * Curves to draw, with the row each is from: where two curves from one
     * row meet end to end, as the halves of a circle do, neither end gets
     * a dot.
     */
    curves: readonly { curve: Curve; color: string; row: number }[];
    points: readonly { point: Point; color: string }[];
    scope: Scope;
  }

  let { regions, curves, points, scope }: Props = $props();

  /** What a compute function compiled in a worker is. */
  type CompiledBy<K extends keyof ComputeClient> = Awaited<
    ReturnType<ComputeClient[K]>
  >;
  type Sampler = CompiledBy<"compileCurve">;
  type KeyPoints = CompiledBy<"compileKeyPoints">;
  type Test = CompiledBy<"compileHolds">;
  type Line = CompiledBy<"compileFloat">;
  type Share = CompiledBy<"compileDenseShare">;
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
    contentFrame = undefined;
    marked = [];
    shownMarks = [];
    shimmerFrame = undefined;
    shimmering = { frame, lines: [], regions: [] };
    compose();
  }

  onDestroy(() => {
    // A compiling still under way disposes of what it made.
    compiling++;
    for (const k of keptNow) k.dispose();
    keptNow = [];
  });

  const noSample: CurveSample = {
    pieces: [],
    holes: [],
    dots: [],
    asymptotes: [],
  };

  let canvas: HTMLCanvasElement | undefined = $state();
  let shimmerCanvas: HTMLCanvasElement | undefined = $state();
  let width = $state(0);
  let height = $state(0);
  /** The graph point at the middle of the canvas, and pixels per unit. */
  let view = $state({ x: 0, y: 0, scale: 50 });

  /** A view of the graph, at a size: what one drawing is of. */
  interface Frame {
    readonly x: number;
    readonly y: number;
    readonly scale: number;
    readonly width: number;
    readonly height: number;
  }

  /**
   * The view being drawn: the worker's drawing's own while that's drawn,
   * and the live view while the canvas is put together from it.
   */
  let frame: Frame = { x: 0, y: 0, scale: 50, width: 0, height: 0 };

  const screenX = (f: Frame, x: number) => f.width / 2 + (x - f.x) * f.scale;
  const screenY = (f: Frame, y: number) => f.height / 2 - (y - f.y) * f.scale;
  const graphX = (f: Frame, px: number) => f.x + (px - f.width / 2) / f.scale;
  const graphY = (f: Frame, py: number) => f.y - (py - f.height / 2) / f.scale;

  // Where things are on the canvas as it's drawn.
  const toScreenX = (x: number) => screenX(frame, x);
  const toScreenY = (y: number) => screenY(frame, y);
  const toGraphX = (px: number) => graphX(frame, px);
  const toGraphY = (py: number) => graphY(frame, py);

  /** A grid step of 1, 2 or 5 times a power of ten, at least `min` pixels. */
  function gridStep(min: number): number {
    const raw = min / frame.scale;
    const power = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  }

  /** A grid label, without floating-point noise. */
  const label = (value: number) =>
    String(Number(value.toPrecision(12))).replace("-", "−");

  function drawGrid(ctx: CanvasRenderingContext2D) {
    const { width, height } = frame;
    const major = gridStep(80);
    const minor = major / (String(major).includes("2") ? 4 : 5);
    for (const [step, color] of [
      [minor, "#f0f0f0"],
      [major, "#d8d8d8"],
    ] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (
        let x = Math.ceil(toGraphX(0) / step) * step;
        toScreenX(x) < width;
        x += step
      ) {
        const px = Math.round(toScreenX(x)) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
      }
      for (
        let y = Math.floor(toGraphY(0) / step) * step;
        toScreenY(y) < height;
        y -= step
      ) {
        const py = Math.round(toScreenY(y)) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
      }
      ctx.stroke();
    }

    // Axes, with labels kept on screen when an axis is off it.
    const ax = Math.min(Math.max(toScreenX(0), 0), width);
    const ay = Math.min(Math.max(toScreenY(0), 0), height);
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ax, 0);
    ctx.lineTo(ax, height);
    ctx.moveTo(0, ay);
    ctx.lineTo(width, ay);
    ctx.stroke();

    ctx.fillStyle = "#555";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (
      let x = Math.ceil(toGraphX(0) / major) * major;
      toScreenX(x) < width;
      x += major
    ) {
      if (Math.abs(x) < major / 2) continue;
      ctx.fillText(label(x), toScreenX(x), Math.min(ay + 4, height - 16));
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (
      let y = Math.floor(toGraphY(0) / major) * major;
      toScreenY(y) < height;
      y -= major
    ) {
      if (Math.abs(y) < major / 2) continue;
      ctx.fillText(label(y), Math.max(ax - 4, 28), toScreenY(y));
    }
  }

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

  /** Where a curve along `along` runs across the frame. */
  function onScreenRange(f: Frame, along: "x" | "y"): [number, number] {
    return along === "x"
      ? [graphX(f, 0), graphX(f, f.width)]
      : [graphY(f, f.height), graphY(f, 0)];
  }

  /** A light dashed line across the graph at each asymptote. */
  function drawAsymptotes(
    ctx: CanvasRenderingContext2D,
    { asymptotes }: CurveSample,
    along: "x" | "y",
  ) {
    ctx.strokeStyle = "#bbb";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    for (const t of asymptotes) {
      if (along === "x") {
        const px = toScreenX(t);
        ctx.moveTo(px, 0);
        ctx.lineTo(px, frame.height);
      } else {
        const py = toScreenY(t);
        ctx.moveTo(0, py);
        ctx.lineTo(frame.width, py);
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawCurve(
    ctx: CanvasRenderingContext2D,
    curve: Curve,
    { pieces }: CurveSample,
    color: string,
    strokes: Map<object, Stroke> | undefined,
  ) {
    const along = curve.along;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    for (const piece of pieces) {
      // A piece is drawn in runs of one stroke, each its own path.
      let stroke: Stroke = "none";
      const finish = () => {
        if (stroke !== "none") ctx.stroke();
      };
      const strokeOf = piece.map((point): Stroke | undefined =>
        !Number.isFinite(point.v)
          ? undefined
          : strokes
            ? strokes.get(point)
            : "solid",
      );
      for (const [i, { t, v }] of piece.entries()) {
        const p = along === "x" ? toScreenX(t) : toScreenY(t);
        const q = across(v, along);
        const [px, py] = along === "x" ? [p, q] : [q, p];
        // An end at a pole has no point to test, so takes the stroke of the
        // point beside it: the next one at the start of a piece.
        const here: Stroke =
          strokeOf[i] ?? strokeOf[i === 0 ? 1 : i - 1] ?? "solid";
        if (i === 0 || here !== stroke) {
          // End the run at this point, so runs meet without a gap.
          if (i > 0 && stroke !== "none") ctx.lineTo(px, py);
          finish();
          stroke = here;
          ctx.setLineDash(stroke === "dashed" ? [8, 6] : []);
          ctx.beginPath();
          ctx.moveTo(px, py);
        } else ctx.lineTo(px, py);
      }
      finish();
    }
    ctx.setLineDash([]);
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
    ctx: CanvasRenderingContext2D,
    { holes, dots }: CurveSample,
    along: "x" | "y",
    color: string,
    joined: (px: number, py: number) => boolean,
  ) {
    ctx.lineWidth = 2;
    for (const [marks, fill] of [
      [holes, "#fff"],
      [dots, color],
    ] as const) {
      for (const point of marks) {
        const [px, py] = onScreen(point, along);
        if (marks === dots && joined(px, py)) continue;
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, 2 * Math.PI);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.stroke();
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
  function drawKeyPoint(
    ctx: CanvasRenderingContext2D,
    { x, y }: Marked,
    shown: boolean,
  ) {
    ctx.beginPath();
    ctx.arc(toScreenX(x), toScreenY(y), shown ? 5 : 4.5, 0, 2 * Math.PI);
    ctx.fillStyle = shown ? "rgba(60, 60, 60, 0.6)" : "rgba(80, 80, 80, 0.3)";
    ctx.fill();
  }

  /** A dot at `point`, with a white ring so it shows over curves. */
  function drawPoint(
    ctx: CanvasRenderingContext2D,
    { x, y }: Point,
    color: string,
  ) {
    ctx.beginPath();
    ctx.arc(toScreenX(x), toScreenY(y), 5, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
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

  /** Works out all the graph shows of `f`, in the workers, then draws it. */
  async function render(f: Frame) {
    if (!canvas || f.width === 0) return;
    const curvesNow = compiled;
    const regionsNow = compiledRegions;
    const [drawn, regionsDrawn] = await Promise.all([
      settled(
        curvesNow.map(async (c): Promise<Drawn> => {
          const along = c.curve.along;
          const [from, to] = onScreenRange(f, along);
          const [sample, dense, keyPoints] = await Promise.all([
            c.sample ? c.sample(from, to, 0.5 / f.scale) : noSample,
            Promise.all(c.dense.map((s) => s(from, to, 0.5 / f.scale))),
            c.keyPoints?.(from, to, 1 / f.scale),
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
            denseRegion(r, f),
          ]);
          return { compiled: r, fill, dense };
        }),
      ),
    ]);
    // Compiled again meanwhile: this is out of date, and another is coming.
    if (curvesNow !== compiled || regionsNow !== compiledRegions) return;
    draw(f, drawn, regionsDrawn);
  }

  /**
   * The last drawing of the regions and curves, offscreen, and the view it's
   * of. As the view moves, the canvas shows it moved and scaled to fit, as a
   * map shows its old tiles, until the drawing of the new view is ready.
   */
  let content: HTMLCanvasElement | undefined;
  let contentFrame: Frame | undefined;
  /** The view the shimmer was last drawn for. */
  let shimmerFrame: Frame | undefined;
  /** The key points whose coordinates show, as last found. */
  let shownMarks: (Marked & { id: number })[] = [];

  /** Draws the regions and curves worked out for `f`, then shows them. */
  function draw(
    f: Frame,
    drawn: readonly Drawn[],
    regionsDrawn: readonly {
      compiled: CompiledRegion;
      fill: Stretch[];
      dense: ShimmerRegion | undefined;
    }[],
  ) {
    content ??= document.createElement("canvas");
    frame = f;
    const ctx = fitCanvas(
      content,
      f.width,
      f.height,
      window.devicePixelRatio || 1,
    );
    for (const { compiled: region, fill } of regionsDrawn) {
      const along = region.region.along;
      ctx.fillStyle = region.color;
      ctx.globalAlpha = 0.25;
      for (const { p, from, to } of fill) {
        if (along === "x") ctx.fillRect(p, from, 1, to - from);
        else ctx.fillRect(from, p, to - from, 1);
      }
      ctx.globalAlpha = 1;
    }
    for (const { compiled: c, sample, dense } of drawn) {
      drawAsymptotes(ctx, sample, c.curve.along);
      for (const d of dense) drawAsymptotes(ctx, d, c.curve.along);
    }
    for (const { compiled: c, sample, strokes } of drawn) {
      drawCurve(ctx, c.curve, sample, c.color, strokes);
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
      drawMarks(ctx, sample, c.curve.along, c.color, joined);
    }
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
    shimmerFrame = f;
    shimmering = {
      frame: f,
      lines: denseLines(drawn, denseRegions),
      regions: denseRegions.map((r) => r.drawn),
    };
    contentFrame = f;
    compose();
  }

  /**
   * Where a drawing of view `from` goes to show the live view `to`: how far
   * it moves, and how much it's scaled, about its top left corner.
   */
  function fit(from: Frame, to: Frame) {
    const k = to.scale / from.scale;
    return {
      k,
      dx: to.width / 2 + (from.x - to.x) * to.scale - (k * from.width) / 2,
      dy: to.height / 2 - (from.y - to.y) * to.scale - (k * from.height) / 2,
    };
  }

  /**
   * The canvas for the live view, at once: the grid, the last drawing of the
   * regions and curves moved and scaled to fit, and on top the key points,
   * points and labels, which need no math to place.
   */
  function compose() {
    if (!canvas || width === 0) return;
    frame = { ...view, width, height };
    const ctx = fitCanvas(canvas, width, height, window.devicePixelRatio || 1);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    drawGrid(ctx);
    if (content && contentFrame) {
      const { k, dx, dy } = fit(contentFrame, frame);
      ctx.save();
      ctx.translate(dx, dy);
      ctx.scale(k, k);
      ctx.drawImage(content, 0, 0, contentFrame.width, contentFrame.height);
      ctx.restore();
    }
    for (const m of marked) {
      const isShown = shownMarks.some((s) => s.x === m.x && s.y === m.y);
      drawKeyPoint(ctx, m, isShown);
    }
    for (const { point, color } of points) drawPoint(ctx, point, color);
    labels = shownMarks.map((m) => ({
      ...m,
      left: toScreenX(m.x),
      top: toScreenY(m.y),
    }));
    if (shimmerCanvas && shimmerFrame) {
      const { k, dx, dy } = fit(shimmerFrame, frame);
      shimmerCanvas.style.transformOrigin = "0 0";
      shimmerCanvas.style.transform = `translate(${dx}px, ${dy}px) scale(${k})`;
    }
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
          await render({ ...view, width, height });
        } while (again);
      } finally {
        rendering = false;
      }
    })();
  }

  // A pan or zoom shows at once, from the last drawing, and asks the workers
  // for a drawing of the new view.
  $effect(() => {
    (void view.x, view.y, view.scale, width, height, canvas, shimmerCanvas);
    void points;
    compose();
    // After this effect, so what the drawing sets isn't read by it.
    queueMicrotask(redraw);
  });

  // New curves or regions, or a key point shown or hidden, draw again.
  $effect(() => {
    (void compiled, compiledRegions, pinned);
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

  let dragFrom: { px: number; py: number; x: number; y: number } | undefined;
  /** Whether the pointer has moved far enough since it went down to drag. */
  let dragged = false;

  /** The key point drawn nearest the pointer, within reach of a click. */
  function keyPointAt(event: PointerEvent): Marked | undefined {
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

  function pointerdown(event: PointerEvent) {
    canvas!.setPointerCapture(event.pointerId);
    dragFrom = { px: event.clientX, py: event.clientY, x: view.x, y: view.y };
    dragged = false;
  }
  function pointermove(event: PointerEvent) {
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
    view.x = dragFrom.x - (event.clientX - dragFrom.px) / view.scale;
    view.y = dragFrom.y + (event.clientY - dragFrom.py) / view.scale;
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

  /** Zooms by `factor`, keeping the graph point under (px, py) in place. */
  function zoom(factor: number, px = width / 2, py = height / 2) {
    const now = { ...view, width, height };
    const [x, y] = [graphX(now, px), graphY(now, py)];
    const scale = Math.min(Math.max(view.scale * factor, 1e-3), 1e6);
    view = {
      scale,
      x: x - (px - width / 2) / scale,
      y: y + (py - height / 2) / scale,
    };
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    const rect = canvas!.getBoundingClientRect();
    zoom(
      Math.exp(-event.deltaY * 0.002),
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
  }
</script>

<div class="graph" bind:clientWidth={width} bind:clientHeight={height}>
  <canvas
    bind:this={canvas}
    style:width="{width}px"
    style:height="{height}px"
    onpointerdown={pointerdown}
    onpointermove={pointermove}
    onpointerup={pointerup}
    onpointercancel={pointercancel}
    onwheel={wheel}
  ></canvas>
  <canvas
    class="shimmer"
    bind:this={shimmerCanvas}
    style:width="{width}px"
    style:height="{height}px"
    aria-hidden="true"
  ></canvas>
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
  <div class="zoom">
    <button aria-label="Zoom in" onclick={() => zoom(1.5)}>+</button>
    <button aria-label="Zoom out" onclick={() => zoom(1 / 1.5)}>−</button>
    <button
      aria-label="Reset view"
      onclick={() => (view = { x: 0, y: 0, scale: 50 })}>⌂</button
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
    touch-action: none;
    cursor: grab;
  }
  canvas:active {
    cursor: grabbing;
  }
  .shimmer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .zoom {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .zoom button {
    width: 2rem;
    height: 2rem;
    border: 1px solid #ccc;
    border-radius: 0.375rem;
    background: #fff;
    font-size: 1rem;
    cursor: pointer;
  }
  .zoom button:hover {
    background: #f4f4f4;
  }
</style>
