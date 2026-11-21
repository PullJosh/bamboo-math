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
          compileCurve(branch, scope, curve.along, { where: dense!.where }),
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
  let shimmer: HTMLCanvasElement | undefined = $state();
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

  /**
   * A speck of a dense curve, which twinkles in and out at `speed` lives a
   * second, at a fresh place along its line each life.
   */
  interface Speck {
    phase: number;
    speed: number;
    size: number;
  }

  /** How many pixels of a dense curve there are for each speck. */
  const pixelsPerSpeck = 1.4;
  /** How wide a dense curve's band is, in pixels. */
  const bandWidth = 4.75;

  /** A number from 0 to 1 that looks random, the same for the same inputs. */
  function hash(a: number, b: number): number {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  /** A polyline on screen with its points' distances along it. */
  interface Line {
    readonly points: readonly [number, number][];
    readonly lengths: readonly number[];
    readonly color: string;
  }

  /** The point `d` pixels along `line`. */
  function pointAlong({ points, lengths }: Line, d: number): [number, number] {
    let lo = 0;
    let hi = lengths.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid]! <= d) lo = mid;
      else hi = mid;
    }
    const span = lengths[hi]! - lengths[lo]! || 1;
    const k = (d - lengths[lo]!) / span;
    const [ax, ay] = points[lo]!;
    const [bx, by] = points[hi] ?? points[lo]!;
    return [ax + (bx - ax) * k, ay + (by - ay) * k];
  }

  /** Each dense curve's pieces on screen, as polylines. */
  function denseLines(): Line[] {
    const lines: Line[] = [];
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
          const lengths = [0];
          for (let i = 1; i < points.length; i++) {
            const [ax, ay] = points[i - 1]!;
            const [bx, by] = points[i]!;
            lengths.push(lengths[i - 1]! + Math.hypot(bx - ax, by - ay));
          }
          if (points.length > 0) lines.push({ points, lengths, color });
        }
      }
    }
    return lines;
  }

  // The shimmer: each dense curve's band is drawn as a mask, and specks
  // twinkling along it are kept only inside the mask, so the curve reads as
  // a line made of glittering dust. It animates only while there's a dense
  // curve, and holds still for anyone who prefers reduced motion.
  $effect(() => {
    if (!shimmer || width === 0) return;
    (void view.x, view.y, view.scale);
    const lines = denseLines();
    const ratio = window.devicePixelRatio || 1;
    shimmer.width = width * ratio;
    shimmer.height = height * ratio;
    const ctx = shimmer.getContext("2d")!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (lines.length === 0) return;

    const mask = document.createElement("canvas");
    mask.width = shimmer.width;
    mask.height = shimmer.height;
    const mctx = mask.getContext("2d")!;

    const specks = lines.map((line, i) =>
      Array.from(
        { length: Math.ceil(line.lengths.at(-1)! / pixelsPerSpeck) + 1 },
        (_, j): Speck => ({
          phase: hash(i, j),
          speed: 0.4 + hash(j, i) * 0.9,
          size: 0.75 + hash(i + j, j) * 1.25,
        }),
      ),
    );

    const strokeBands = (c: CanvasRenderingContext2D, lineWidth: number) => {
      c.lineWidth = lineWidth;
      c.lineCap = "round";
      c.lineJoin = "round";
      for (const { points, color } of lines) {
        c.strokeStyle = color;
        c.beginPath();
        points.forEach(([x, y], i) =>
          i === 0 ? c.moveTo(x, y) : c.lineTo(x, y),
        );
        c.stroke();
      }
    };

    const frame = (time: number) => {
      const seconds = time / 1000;
      mctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      mctx.globalCompositeOperation = "source-over";
      mctx.clearRect(0, 0, width, height);
      strokeBands(mctx, bandWidth);
      // The band in one color, then only the specks inside it.
      mctx.globalCompositeOperation = "source-in";
      mctx.fillStyle = "#000";
      mctx.fillRect(0, 0, width, height);
      mctx.save();
      mctx.globalCompositeOperation = "destination-in";
      // A speck's life: it fades in at a fresh place, glows, and fades out.
      mctx.beginPath();
      for (const [i, line] of lines.entries()) {
        const total = line.lengths.at(-1)!;
        for (const [j, speck] of specks[i]!.entries()) {
          const age = seconds * speck.speed + speck.phase;
          const life = Math.floor(age);
          const glow = Math.sin((age - life) * Math.PI);
          if (glow < 0.15) continue;
          const [x, y] = pointAlong(line, hash(j, life) * total);
          const offset = (hash(life, j) - 0.5) * bandWidth;
          const r = speck.size * glow;
          mctx.moveTo(x + r, y + offset);
          mctx.arc(x, y + offset, r, 0, 2 * Math.PI);
        }
      }
      mctx.fill();
      mctx.restore();

      ctx.clearRect(0, 0, width, height);
      // The specks, tinted with each curve's color.
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(mask, 0, 0);
      ctx.restore();
      ctx.globalCompositeOperation = "source-atop";
      strokeBands(ctx, bandWidth + 2);
      // A very faint band behind them, so the curve's shape reads between specks.
      ctx.globalCompositeOperation = "destination-over";
      ctx.globalAlpha = 0.07;
      strokeBands(ctx, bandWidth);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    // Draw at once, not on the next animation frame: a resize or pan runs
    // this again before that frame comes, which would leave it blank.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      frame(0);
      return;
    }
    frame(performance.now());
    let request = requestAnimationFrame(function loop(time) {
      frame(time);
      request = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(request);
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
    bind:this={shimmer}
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
