<script lang="ts">
  // The graph: a grid and axes, each curve sampled once per pixel with
  // compute's `compileFloat`, and points. Drag to pan, scroll to zoom.
  import { compileFloat, type Scope } from "@math-libraries/compute";
  import type { Curve, Point } from "./interpret";

  interface Props {
    curves: readonly { curve: Curve; color: string }[];
    points: readonly { point: Point; color: string }[];
    scope: Scope;
  }

  let { curves, points, scope }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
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

  function drawCurve(
    ctx: CanvasRenderingContext2D,
    curve: Curve,
    color: string,
  ) {
    const along = curve.along;
    const valueAt = compileFloat(curve.node, scope, along);
    const length = along === "x" ? width : height;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    let drawing = false;
    let previous = NaN;
    for (let p = 0; p <= length; p += 0.5) {
      const t = along === "x" ? toGraphX(p) : toGraphY(p);
      const v = valueAt(t);
      const q = along === "x" ? toScreenY(v) : toScreenX(v);
      // Lift the pen where there's no value, or where the curve jumps
      // farther than the whole graph between two samples (an asymptote).
      const jump = Math.abs(q - previous) > Math.max(width, height);
      if (!Number.isFinite(q) || jump) {
        drawing = false;
      }
      if (Number.isFinite(q)) {
        const clamped = Math.min(Math.max(q, -1e4), 1e4);
        const [px, py] = along === "x" ? [p, clamped] : [clamped, p];
        if (drawing) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
        drawing = true;
      }
      previous = q;
    }
    ctx.stroke();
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
    for (const { curve, color } of curves) drawCurve(ctx, curve, color);
    for (const { point, color } of points) drawPoint(ctx, point, color);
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
