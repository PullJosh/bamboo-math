<script lang="ts">
  // A small plot of sampled curves: compute's `compileCurve` has already
  // cut each into pieces and found its holes, ends and asymptotes, so this
  // only chooses a window and draws. Curves the graph is only dense on
  // shimmer on a canvas over the plot, as in the graphing calculator.
  import type { CurvePoint } from "@bamboo-math/compute";
  import { shimmer, type ShimmerLine } from "../shimmer";
  import type { Plot } from "./diagnose";

  let { plot }: { plot: Plot } = $props();
  const uid = $props.id();
  const clip = `plot-area-${uid}`;

  const width = 640;
  const height = 320;

  /**
   * The bands of a curve, where it goes back and forth more often than it's
   * sampled, each as one line from end to end so closely that it fills them.
   */
  const threaded = ({ sample }: Plot["curves"][number]): CurvePoint[][] =>
    sample.bands.map((band) =>
      band.flatMap(({ t, low, high }, i) =>
        (i % 2 === 0 ? [low, high] : [high, low]).map((v) => ({ t, v })),
      ),
    );

  /** A curve point in graph coordinates, whichever way its curve runs. */
  const at = (along: "x" | "y", { t, v }: CurvePoint) =>
    along === "x" ? { x: t, y: v } : { x: v, y: t };

  /**
   * The y range shown: the same scale as x for a curve like a circle, and
   * otherwise most of the curves' values, leaving out the far tails near
   * asymptotes, with 0 in view.
   */
  const yRange = $derived.by((): readonly [number, number] => {
    if (plot.y) return plot.y;
    const [x0, x1] = plot.x;
    if (plot.equal) {
      const half = ((x1 - x0) * height) / width / 2;
      return [-half, half];
    }
    const ys = plot.curves
      .flatMap((c) =>
        [...c.sample.pieces, ...threaded(c)]
          .flat()
          .map((p) => at(c.along, p).y),
      )
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (ys.length === 0) return [-5, 5];
    const low = Math.min(0, ys[Math.floor(ys.length * 0.03)]!);
    const high = Math.max(0, ys[Math.floor(ys.length * 0.97)]!);
    const pad = Math.max((high - low) * 0.1, 1);
    return [low - pad, high + pad];
  });

  const sx = (x: number) => ((x - plot.x[0]) / (plot.x[1] - plot.x[0])) * width;
  const sy = (y: number) =>
    height - ((y - yRange[0]) / (yRange[1] - yRange[0])) * height;
  /** A screen y, kept just past the edges for ±∞ at a pole. */
  const clampY = (y: number) => Math.max(-10, Math.min(height + 10, sy(y)));

  /** Grid lines at a round step, about every 60 pixels. */
  function ticks([from, to]: readonly [number, number], pixels: number) {
    const raw = ((to - from) * 60) / pixels;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
    const found: number[] = [];
    for (let t = Math.ceil(from / step) * step; t <= to; t += step) {
      found.push(Number(t.toPrecision(12)));
    }
    return found;
  }

  const path = (along: "x" | "y", piece: readonly CurvePoint[]) =>
    piece
      .map((p, i) => {
        const { x, y } = at(along, p);
        return `${i === 0 ? "M" : "L"}${sx(x).toFixed(1)},${clampY(y).toFixed(1)}`;
      })
      .join("");

  const label = (n: number) => String(n).replace("-", "−");

  /** One legend entry for each curve, not for each of its dense branches. */
  const legend = $derived(
    plot.curves.filter(
      (c, i) =>
        plot.curves.findIndex(
          (d) => d.label === c.label && d.color === c.color,
        ) === i,
    ),
  );

  let canvas: HTMLCanvasElement | undefined = $state();

  /** The dense curves' pieces in the plot's pixels. */
  const denseLines = $derived(
    plot.curves
      .filter((c) => c.dense)
      .flatMap((c) =>
        [...c.sample.pieces, ...threaded(c)].map((piece): ShimmerLine => ({
          color: c.color,
          open: c.dashed,
          points: piece
            .filter((p) => !Number.isNaN(p.v))
            .map((p) => {
              const { x, y } = at(c.along, p);
              return [sx(x), clampY(y)] as const;
            }),
        })),
      ),
  );

  $effect(() => {
    if (!canvas) return;
    return shimmer(canvas, width, height, denseLines);
  });

  /**
   * The region where an inequality holds, as one path: a rectangle for each
   * run of cells in each row.
   */
  const regionPath = $derived.by(() => {
    if (!plot.region) return "";
    const { columns, rows } = plot.region;
    const w = width / columns;
    const h = height / rows.length;
    return rows
      .flatMap((runs, r) =>
        runs.map(
          ([first, end]) =>
            `M${(first * w).toFixed(1)},${(r * h).toFixed(1)}h${((end - first) * w).toFixed(1)}v${h.toFixed(1)}h${(-(end - first) * w).toFixed(1)}z`,
        ),
      )
      .join("");
  });

  /**
   * Whether an end dot is where another curve's end is too, as where the
   * halves of a circle meet: those ends are joined, so get no dot.
   */
  const joined = (curve: number, x: number, y: number) =>
    plot.curves.some(
      (other, i) =>
        i !== curve &&
        other.sample.dots.some((dot) => {
          const p = at(other.along, dot);
          return Math.hypot(sx(p.x) - sx(x), sy(p.y) - sy(y)) < 1;
        }),
    );
</script>

<figure>
  <div class="frame">
    <svg viewBox="0 0 {width} {height}" role="img" aria-label="Plot">
      <defs>
        <clipPath id={clip}>
          <rect {width} {height} />
        </clipPath>
      </defs>
      {#if plot.region}
        <path
          class="region"
          d={regionPath}
          fill={plot.region.color}
          shape-rendering="crispEdges"
        />
      {/if}
      {#each ticks(plot.x, width) as x (x)}
        <line class="grid" x1={sx(x)} x2={sx(x)} y2={height} />
        {#if x !== 0 && sx(x) > 12 && sx(x) < width - 12}
          <text
            class="tick"
            x={sx(x)}
            y={Math.min(height - 4, Math.max(12, sy(0) + 14))}>{label(x)}</text
          >
        {/if}
      {/each}
      {#each ticks(yRange, height) as y (y)}
        <line class="grid" y1={sy(y)} y2={sy(y)} x2={width} />
        {#if y !== 0 && sy(y) > 10 && sy(y) < height - 6}
          <text
            class="tick"
            text-anchor="end"
            x={Math.min(width - 4, Math.max(28, sx(0) - 4))}
            y={sy(y) + 4}>{label(y)}</text
          >
        {/if}
      {/each}
      <line class="axis" x1={sx(0)} x2={sx(0)} y2={height} />
      <line class="axis" y1={sy(0)} y2={sy(0)} x2={width} />
      <g clip-path="url(#{clip})">
        {#each plot.curves as curve, i (i)}
          {#each curve.sample.asymptotes as t (t)}
            {#if curve.along === "x"}
              <line class="asymptote" x1={sx(t)} x2={sx(t)} y2={height} />
            {:else}
              <line class="asymptote" y1={sy(t)} y2={sy(t)} x2={width} />
            {/if}
          {/each}
          {#if !curve.dense}
            {#each curve.sample.pieces as piece, j (j)}
              <path
                d={path(curve.along, piece)}
                stroke={curve.color}
                class="curve"
                class:dashed={curve.dashed}
              />
            {/each}
            {#each threaded(curve) as band, j (j)}
              <path
                d={path(curve.along, band)}
                stroke={curve.color}
                class="curve"
              />
            {/each}
            {#each curve.sample.dots as dot, j (j)}
              {@const p = at(curve.along, dot)}
              {#if !joined(i, p.x, p.y)}
                <circle cx={sx(p.x)} cy={sy(p.y)} r="3.5" fill={curve.color} />
              {/if}
            {/each}
            {#each curve.sample.holes as hole, j (j)}
              {@const p = at(curve.along, hole)}
              <circle
                cx={sx(p.x)}
                cy={sy(p.y)}
                r="3.5"
                fill="#fff"
                stroke={curve.color}
                stroke-width="2"
              />
            {/each}
          {/if}
        {/each}
        {#each plot.marks as mark, i (i)}
          <circle
            class="mark"
            class:open={mark.open}
            cx={sx(mark.x)}
            cy={sy(mark.y)}
            r="4.5"
          >
            <title>{mark.label}</title>
          </circle>
        {/each}
      </g>
    </svg>
    <canvas class="shimmer" bind:this={canvas} aria-hidden="true"></canvas>
  </div>
  {#if legend.length > 1}
    <figcaption>
      {#each legend as curve, i (i)}
        <span
          ><span
            class="swatch"
            class:dashed={curve.dashed}
            style:color={curve.color}
          ></span>{curve.label}</span
        >
      {/each}
    </figcaption>
  {/if}
</figure>

<style>
  figure {
    margin: 0;
  }
  .frame {
    position: relative;
  }
  /* Over the plot area, inside the svg's border, scaled with it. */
  .shimmer {
    position: absolute;
    inset: 1px;
    width: calc(100% - 2px);
    height: calc(100% - 2px);
    pointer-events: none;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
    background: #fff;
    border: 1px solid #e3e3e3;
    border-radius: 0.375rem;
  }
  .grid {
    stroke: #eee;
  }
  .axis {
    stroke: #999;
  }
  .tick {
    font-size: 11px;
    fill: #888;
    text-anchor: middle;
  }
  .tick[text-anchor="end"] {
    text-anchor: end;
  }
  .asymptote {
    stroke: #bbb;
    stroke-dasharray: 4 4;
  }
  .curve {
    fill: none;
    stroke-width: 2.5;
    stroke-linejoin: round;
  }
  .curve.dashed {
    stroke-dasharray: 8 6;
  }
  .mark {
    fill: #222;
    stroke: #fff;
    stroke-width: 1.5;
  }
  .mark.open {
    fill: #fff;
    stroke: #222;
    stroke-width: 2;
  }
  .region {
    opacity: 0.18;
  }
  figcaption {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin-top: 0.4rem;
    font-size: 0.8rem;
    color: #555;
  }
  .swatch {
    display: inline-block;
    width: 0.7rem;
    height: 0.2rem;
    margin-right: 0.35rem;
    vertical-align: middle;
    border-radius: 0.1rem;
    background: currentColor;
  }
  .swatch.dashed {
    background: repeating-linear-gradient(
      90deg,
      currentColor 0 0.25rem,
      transparent 0.25rem 0.4rem
    );
  }
</style>
