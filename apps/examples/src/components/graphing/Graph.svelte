<script lang="ts">
  // The graph: a grid and axes, shaded regions, each curve sampled twice per
  // pixel with compute's `compileCurve` (which also finds its holes, ends and
  // asymptotes), and points. Drag to pan, scroll to zoom. Curves that are
  // dense with points, as (−2)^x is on 2^x and −2^x, shimmer on a canvas of
  // their own above the graph.
  import {
    compileCurve,
    compileFloat,
    compileHolds,
    denseBranches,
    type CurvePoint,
    type CurveSample,
    type Scope,
  } from "@math-libraries/compute";
  import type { Node } from "@math-libraries/structs";
  import { shimmer, type ShimmerLine } from "../shimmer";
  import type { Curve, Point, Region } from "./interpret";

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
   * Shades where a region's relation holds. Each line of pixels across the
   * graph (a column for a region along x, a row along y) is cut where the
   * boundaries cross it, and the relation holds or fails throughout each
   * piece, so one test at the middle of a piece decides all of it.
   */
  function drawRegion(
    ctx: CanvasRenderingContext2D,
    region: Region,
    color: string,
  ) {
    const along = region.along;
    const holdsAt = compileHolds(region.relation, scope, ["x", "y"]);
    const boundaries = region.boundaries.map((node) =>
      compileFloat(node, scope, along),
    );
    const length = along === "x" ? width : height;
    const across = along === "x" ? height : width;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25;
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
        const inside =
          along === "x"
            ? holdsAt(t, toGraphY(middle))
            : holdsAt(toGraphX(middle), t);
        if (!inside) continue;
        if (along === "x") ctx.fillRect(p, from, 1, to - from);
        else ctx.fillRect(from, p, to - from, 1);
      }
    }
    ctx.globalAlpha = 1;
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
    const ratio = window.devicePixelRatio || 1;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    // Read the view so a pan or zoom redraws.
    (void view.x, view.y, view.scale);
    drawGrid(ctx);
    for (const { region, color } of regions) drawRegion(ctx, region, color);
    const sampled = compiled.map(({ curve, color, row, sample }) => ({
      curve,
      color,
      row,
      sample: sampleOnScreen(sample, curve.along),
    }));
    for (const { curve, sample } of sampled) {
      drawAsymptotes(ctx, sample, curve.along);
    }
    for (const { curve, dense } of compiled) {
      for (const branch of dense) {
        drawAsymptotes(ctx, sampleOnScreen(branch, curve.along), curve.along);
      }
    }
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
    for (const { point, color } of points) drawPoint(ctx, point, color);
  });

  /** Each dense curve's pieces on screen, as polylines. */
  function denseLines(): ShimmerLine[] {
    const lines: ShimmerLine[] = [];
    for (const { curve, color, dense } of compiled) {
      for (const branch of dense) {
        for (const piece of sampleOnScreen(branch, curve.along).pieces) {
          const points: [number, number][] = [];
          for (const { t, v } of piece) {
            if (Number.isNaN(v)) continue;
            const p = curve.along === "x" ? toScreenX(t) : toScreenY(t);
            const q = across(v, curve.along);
            points.push(curve.along === "x" ? [p, q] : [q, p]);
          }
          lines.push({ points, color });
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
    return shimmer(shimmerCanvas, width, height, denseLines());
  });

  let dragFrom: { px: number; py: number; x: number; y: number } | undefined;

  function pointerdown(event: PointerEvent) {
    canvas!.setPointerCapture(event.pointerId);
    dragFrom = { px: event.clientX, py: event.clientY, x: view.x, y: view.y };
  }
  function pointermove(event: PointerEvent) {
    if (!dragFrom) return;
    view.x = dragFrom.x - (event.clientX - dragFrom.px) / view.scale;
    view.y = dragFrom.y + (event.clientY - dragFrom.py) / view.scale;
  }
  function pointerup() {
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
    onpointercancel={pointerup}
    onwheel={wheel}
  ></canvas>
  <canvas
    class="shimmer"
    bind:this={shimmerCanvas}
    style:width="{width}px"
    style:height="{height}px"
    aria-hidden="true"
  ></canvas>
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
