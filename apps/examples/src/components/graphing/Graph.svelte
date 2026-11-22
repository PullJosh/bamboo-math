<script lang="ts">
  // The graph: a grid and axes, shaded regions, each curve sampled twice per
  // pixel with compute's `compileCurve` (which also finds its holes, ends and
  // asymptotes), and points. Drag to pan, scroll to zoom. Curves that are
  // dense with points, as (−2)^x is on 2^x and −2^x, shimmer on a canvas of
  // their own above the graph. Each curve's key points (where it crosses an
  // axis or turns) are gray dots, which show their coordinates when clicked.
  import {
    compileCurve,
    compileDenseShare,
    compileFloat,
    compileHolds,
    compileKeyPoints,
    denseBranches,
    type CurvePoint,
    type CurveSample,
    type Scope,
  } from "@math-libraries/compute";
  import type { Node } from "@math-libraries/structs";
  import {
    fitCanvas,
    shimmer,
    type ShimmerLine,
    type RayEnd,
    type ShimmerRay,
    type ShimmerRegion,
  } from "../shimmer";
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

  type Sampler = (from: number, to: number, step: number) => CurveSample;

  /**
   * Each curve compiled once, finding its special points, until it changes,
   * with the branches it's dense on. A curve dense everywhere, as (−2)^x
   * is, has no solid part to draw.
   */
  const compiled = $derived(
    curves.map(({ curve, color, row }) => {
      const found = denseBranches(curve.node, scope, curve.along);
      const dense = found && "branches" in found ? found : undefined;
      const solid = !dense || dense.where.length > 0;
      return {
        curve,
        color,
        row,
        // A boundary's key points aren't marked, nor a dense curve's.
        keyPoints:
          !dense && !curve.boundary
            ? compileKeyPoints(curve.node, scope, curve.along)
            : undefined,
        sample: solid
          ? compileCurve(curve.node, scope, curve.along)
          : () => noSample,
        dense: (dense?.branches ?? []).map((branch): Sampler =>
          compileCurve(branch.node, scope, curve.along, {
            where: dense!.where,
          }),
        ),
      };
    }),
  );

  /**
   * Each region compiled for drawing: what it needs to be solid, and its
   * dense part's share of solutions, boundaries and branches.
   */
  const compiledRegions = $derived(
    regions.map(({ region, color }) => {
      const dense = region.dense;
      const whereTests = (dense?.where ?? []).map((r) =>
        compileHolds(r, scope, ["x", "y"]),
      );
      const along = region.along;
      return {
        region,
        color,
        holdsAt: compileHolds(region.relation, scope, ["x", "y"]),
        boundaries: region.boundaries.map((node) =>
          compileFloat(node, scope, along),
        ),
        /** Whether a point is where the region is only dense. */
        denseAt: (x: number, y: number) =>
          dense !== undefined && whereTests.every((t) => t(x, y) === true),
        /** Whether the region has a solid part at all. */
        solid: !dense || dense.where.length > 0,
        dense: dense && {
          share: compileDenseShare(region.relation, scope, ["x", "y"]),
          boundaries: dense.boundaries.map((node) =>
            compileFloat(node, scope, along),
          ),
          branches: dense.branches.map((branch) =>
            compileHolds(branch, scope, ["x", "y"]),
          ),
          branchBoundaries: dense.branchBoundaries.map((own) =>
            own.map((node) => compileFloat(node, scope, along)),
          ),
          where: whereTests,
        },
      };
    }),
  );

  /**
   * Each curve's dense branches sampled over the screen, once for each view:
   * the graph draws their asymptotes and the shimmer their specks.
   */
  const denseSamples = $derived(
    compiled.map(({ curve, dense }) =>
      dense.map((sample) => sampleOnScreen(sample, curve.along)),
    ),
  );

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

  const toScreenX = (x: number) => width / 2 + (x - view.x) * view.scale;
  const toScreenY = (y: number) => height / 2 - (y - view.y) * view.scale;
  const toGraphX = (px: number) => view.x + (px - width / 2) / view.scale;
  const toGraphY = (py: number) => view.y - (py - height / 2) / view.scale;

  /** A grid step of 1, 2 or 5 times a power of ten, at least `min` pixels. */
  function gridStep(min: number): number {
    const raw = min / view.scale;
    const power = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  }

  /** A grid label, without floating-point noise. */
  const label = (value: number) =>
    String(Number(value.toPrecision(12))).replace("-", "−");

  function drawGrid(ctx: CanvasRenderingContext2D) {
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
   * How a boundary is drawn at graph point (x, y), from testing its relation
   * there and a pixel and a half to either side, across the curve: solid
   * where the relation holds on the curve, dashed where it holds only
   * beside it, and not at all where it holds on neither side.
   */
  function boundaryStroke(
    relation: Node,
    along: "x" | "y",
  ): (x: number, y: number) => Stroke {
    const holdsAt = compileHolds(relation, scope, ["x", "y"]);
    const step = 1.5 / view.scale;
    return (x, y) => {
      if (holdsAt(x, y)) return "solid";
      const beside =
        along === "x"
          ? holdsAt(x, y - step) || holdsAt(x, y + step)
          : holdsAt(x - step, y) || holdsAt(x + step, y);
      return beside ? "dashed" : "none";
    };
  }

  /** The screen coordinate across a curve for value `v`, kept near the canvas. */
  function across(v: number, along: "x" | "y") {
    const q = along === "x" ? toScreenY(v) : toScreenX(v);
    return Math.min(Math.max(q, -1e4), 1e4);
  }

  /** A curve's sample over the part of the graph on screen. */
  function sampleOnScreen(
    sample: (from: number, to: number, step: number) => CurveSample,
    along: "x" | "y",
  ): CurveSample {
    const [from, to] =
      along === "x"
        ? [toGraphX(0), toGraphX(width)]
        : [toGraphY(height), toGraphY(0)];
    return sample(from, to, 0.5 / view.scale);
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
        ctx.lineTo(px, height);
      } else {
        const py = toScreenY(t);
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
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
  ) {
    const along = curve.along;
    const strokeAt = curve.boundary
      ? boundaryStroke(curve.boundary, along)
      : () => "solid" as const;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    for (const piece of pieces) {
      // A piece is drawn in runs of one stroke, each its own path.
      let stroke: Stroke = "none";
      const finish = () => {
        if (stroke !== "none") ctx.stroke();
      };
      const strokes = piece.map(({ t, v }): Stroke | undefined =>
        !Number.isFinite(v)
          ? undefined
          : along === "x"
            ? strokeAt(t, v)
            : strokeAt(v, t),
      );
      for (const [i, { t, v }] of piece.entries()) {
        const p = along === "x" ? toScreenX(t) : toScreenY(t);
        const q = across(v, along);
        const [px, py] = along === "x" ? [p, q] : [q, p];
        // An end at a pole has no point to test, so takes the stroke of the
        // point beside it: the next one at the start of a piece.
        const here: Stroke =
          strokes[i] ?? strokes[i === 0 ? 1 : i - 1] ?? "solid";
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
  function onScreen({ t, v }: CurvePoint, along: "x" | "y"): [number, number] {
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
   * Calls `each` with every stretch of every line of pixels across the
   * graph (a column for a region along x, a row along y) between where
   * `boundaries` cross it, and the graph point at its middle: a relation
   * holds or fails throughout each, so one test at the middle decides all.
   */
  function eachStretch(
    along: "x" | "y",
    boundaries: readonly ((t: number) => number)[],
    each: (p: number, from: number, to: number, x: number, y: number) => void,
  ) {
    const length = along === "x" ? width : height;
    const across = along === "x" ? height : width;
    for (let p = 0; p < length; p++) {
      const t = along === "x" ? toGraphX(p + 0.5) : toGraphY(p + 0.5);
      const cuts = boundaries
        .map((valueAt) => {
          const v = valueAt(t);
          return along === "x" ? toScreenY(v) : toScreenX(v);
        })
        .filter((q) => q > 0 && q < across)
        .sort((a, b) => a - b);
      const edges = [0, ...cuts, across];
      for (let i = 0; i + 1 < edges.length; i++) {
        const [from, to] = [edges[i]!, edges[i + 1]!];
        if (to <= from) continue;
        const middle = (from + to) / 2;
        if (along === "x") each(p, from, to, t, toGraphY(middle));
        else each(p, from, to, toGraphX(middle), t);
      }
    }
  }

  /**
   * Shades where a region's relation holds, leaving out where it's only
   * dense: those solutions shimmer, and the relation's value there, at the
   * odd pixel that lands on an integer, would shade a stray line.
   */
  function drawRegion(
    ctx: CanvasRenderingContext2D,
    region: (typeof compiledRegions)[number],
  ) {
    if (!region.solid) return;
    const along = region.region.along;
    ctx.fillStyle = region.color;
    ctx.globalAlpha = 0.25;
    eachStretch(along, region.boundaries, (p, from, to, x, y) => {
      if (!region.holdsAt(x, y) || region.denseAt(x, y)) return;
      if (along === "x") ctx.fillRect(p, from, 1, to - from);
      else ctx.fillRect(from, p, to - from, 1);
    });
    ctx.globalAlpha = 1;
  }

  /**
   * A region's dense part on screen. Which branch a point is on depends only
   * on where it is along the region, so each solution is a whole ray across
   * the graph: every point of its line of pixels where its branch holds,
   * starting at a point of the branch's boundary curve, whose specks grow
   * these rays. Its share of solutions at each pixel tints it.
   */
  function denseRegion(
    region: (typeof compiledRegions)[number],
  ): ShimmerRegion | undefined {
    const dense = region.dense;
    if (!dense) return undefined;
    const along = region.region.along;
    const length = along === "x" ? width : height;
    const acrossLength = along === "x" ? height : width;
    const toScreen = along === "x" ? toScreenY : toScreenX;
    const toGraph = along === "x" ? toGraphX : toGraphY;
    const fromScreen = along === "x" ? toGraphY : toGraphX;
    /** A point of the graph, given where it is along and across. */
    const point = (t: number, v: number) =>
      (along === "x" ? [t, v] : [v, t]) as [number, number];
    const where = (x: number, y: number) =>
      dense.where.every((test) => test(x, y) === true);
    const runs: [number, number, number][][] = [];
    const rays = dense.branches.map((): ShimmerRay[][] => []);
    let any = false;
    for (let p = 0; p < length; p++) {
      const t = toGraph(p + 0.5);
      // Each stretch between the boundaries, from one side to the other,
      // with the boundary value at each end (undefined at a screen edge).
      const cuts = dense.boundaries
        .map((valueAt) => valueAt(t))
        .filter((v) => Number.isFinite(v))
        .map((v) => ({ v: v as number | undefined, q: toScreen(v) }))
        .filter(({ q }) => q > 0 && q < acrossLength)
        .sort((a, b) => a.q - b.q)
        // Branches can share a boundary, as both of (ˣ√x)²'s do: one cut,
        // not a stretch of no length between two, whose middle would be on
        // the boundary itself.
        .filter((cut, i, all) => i === 0 || cut.q - all[i - 1]!.q > 1e-6);
      const edges = [
        { q: 0, v: undefined },
        ...cuts,
        { q: acrossLength, v: undefined },
      ];
      const stretches = edges.slice(1).map((end, i) => {
        const start = edges[i]!;
        const [x, y] = point(t, fromScreen((start.q + end.q) / 2));
        return { start, end, x, y };
      });
      for (const { start, end, x, y } of stretches) {
        if (end.q <= start.q) continue;
        const share = dense.share(x, y);
        if (share > 0) {
          (runs[p] ??= []).push([start.q, end.q, share]);
          any = true;
        }
      }
      dense.branches.forEach((holds, b) => {
        const on = stretches.map(
          ({ start, end, x, y }) =>
            end.q > start.q && holds(x, y) === true && where(x, y),
        );
        // Where this branch's own boundaries are across the line, even off
        // the screen, or at ±∞ for a boundary too large for a float.
        const own = dense.branchBoundaries[b]!.map((valueAt) =>
          toScreen(valueAt(t)),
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
          if (!beside || holds(beside.x, beside.y) === true) return undefined;
          return where(beside.x, beside.y) ? "boundary" : undefined;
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

  /**
   * Each curve's key points on screen, once each per row: the halves of a
   * circle share their ends.
   */
  function keyPointsOnScreen(): Marked[] {
    const marked: Marked[] = [];
    for (const { curve, row, keyPoints } of compiled) {
      if (!keyPoints) continue;
      const [from, to] =
        curve.along === "x"
          ? [toGraphX(0), toGraphX(width)]
          : [toGraphY(height), toGraphY(0)];
      const found = keyPoints(from, to, 1 / view.scale);
      if (found.length > mostKeyPoints) continue;
      for (const { t, v, exactT, exactV } of found) {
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

  $effect(() => {
    if (!canvas || width === 0) return;
    const ctx = fitCanvas(canvas, width, height, window.devicePixelRatio || 1);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    // Read the view so a pan or zoom redraws.
    (void view.x, view.y, view.scale);
    drawGrid(ctx);
    for (const region of compiledRegions) drawRegion(ctx, region);
    const sampled = compiled.map(({ curve, color, row, sample }) => ({
      curve,
      color,
      row,
      sample: sampleOnScreen(sample, curve.along),
    }));
    for (const { curve, sample } of sampled) {
      drawAsymptotes(ctx, sample, curve.along);
    }
    compiled.forEach(({ curve }, i) => {
      for (const sample of denseSamples[i] ?? []) {
        drawAsymptotes(ctx, sample, curve.along);
      }
    });
    for (const { curve, color, sample } of sampled) {
      drawCurve(ctx, curve, sample, color);
    }
    for (const { curve, color, row, sample } of sampled) {
      const joined = (px: number, py: number) =>
        sampled.some(
          (other) =>
            other.sample !== sample &&
            other.row === row &&
            other.sample.dots.some((dot) => {
              const [qx, qy] = onScreen(dot, other.curve.along);
              return Math.hypot(px - qx, py - qy) < 1;
            }),
        );
      drawMarks(ctx, sample, curve.along, color, joined);
    }
    marked = keyPointsOnScreen();
    const shown = pinned.flatMap((pin) => {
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
    for (const m of marked) {
      const isShown = shown.some((s) => s.x === m.x && s.y === m.y);
      drawKeyPoint(ctx, m, isShown);
    }
    for (const { point, color } of points) drawPoint(ctx, point, color);
    labels = shown.map((m) => ({
      ...m,
      left: toScreenX(m.x),
      top: toScreenY(m.y),
    }));
  });

  /**
   * Each dense curve's pieces on screen, as polylines, each that bounds one
   * of `regions` (by its relation) linked to it and the branch it bounds.
   */
  function denseLines(regions: readonly { relation: Node }[]): ShimmerLine[] {
    const lines: ShimmerLine[] = [];
    for (const [i, { curve, color }] of compiled.entries()) {
      const region = regions.findIndex((r) => r.relation === curve.boundary);
      for (const [branch, sample] of (denseSamples[i] ?? []).entries()) {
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
    if (!shimmerCanvas || width === 0) return;
    (void view.x, view.y, view.scale);
    const dense = compiledRegions.flatMap((region) => {
      const drawn = denseRegion(region);
      return drawn ? [{ relation: region.region.relation, drawn }] : [];
    });
    return shimmer(
      shimmerCanvas,
      width,
      height,
      denseLines(dense),
      dense.map((r) => r.drawn),
    );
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
    const [x, y] = [toGraphX(px), toGraphY(py)];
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
