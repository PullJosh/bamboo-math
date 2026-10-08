<script lang="ts">
  import {
    describeStep,
    type AnyStep,
    type Description,
    type Path,
    type Rule,
  } from "@math-libraries/compute";
  import type { LatexHighlight } from "./latex.js";
  import Math from "./Math.svelte";
  import Self from "./Trace.svelte";

  let {
    steps,
    rules = [],
  }: { steps: readonly AnyStep[]; rules?: readonly Rule[] } = $props();

  /** Six colors, cycled. */
  const fill = (k: number) => `hl hl-${k % 6}`;

  const RING = 2.5;
  const GAP = 1;

  /**
   * Rings in the given colors, innermost first, as one box-shadow. Earlier
   * shadows paint on top, so each ring and the gap outside it go in order of
   * reach. Gaps are painted in the card's color, so they look transparent.
   */
  function rings(colors: readonly number[]): string {
    const shadows = colors.flatMap((k, i) => {
      const inner = i * (RING + GAP);
      return [
        ...(i > 0 ? [`0 0 0 ${inner}px var(--panel)`] : []),
        `0 0 0 ${inner + RING}px var(--hl-${k % 6})`,
      ];
    });
    const reach = colors.length * RING + (colors.length - 1) * GAP;
    return `border-radius: 3px; padding: 0 1px; margin: 0 ${reach}px; box-shadow: ${shadows.join(", ")}`;
  }

  /**
   * The highlights on each side of a step. Usually each correspondence has one
   * color. When correspondences share an input, as when every term of one
   * factor is multiplied by every term of another, each input gets a color of
   * its own instead, and each output is ringed in the colors of its inputs.
   */
  function sides(step: AnyStep): {
    before: LatexHighlight[];
    after: LatexHighlight[];
  } {
    const key = (path: Path) => JSON.stringify(path);
    const inputs = step.highlights.flatMap((h) => h.before.map(key));
    const shared = new Set(inputs).size < inputs.length;
    const inputColor = new Map([...new Set(inputs)].map((p, i) => [p, i]));

    type Side = Map<string, { path: Path; colors: number[] }>;
    const before: Side = new Map();
    const after: Side = new Map();
    const add = (side: Side, path: Path, colors: readonly number[]) => {
      const entry = side.get(key(path)) ?? { path, colors: [] };
      for (const c of colors) {
        if (!entry.colors.includes(c)) entry.colors.push(c);
      }
      side.set(key(path), entry);
    };
    step.highlights.forEach((h, k) => {
      const colorOf = (path: Path) => (shared ? inputColor.get(key(path))! : k);
      for (const path of h.before) add(before, path, [colorOf(path)]);
      for (const path of h.after) {
        add(after, path, shared ? h.before.map(colorOf) : [k]);
      }
    });

    const at: LatexHighlight[] =
      step.at.length > 0 ? [{ path: step.at, className: "hl-at" }] : [];
    const highlights = (side: Side): LatexHighlight[] => [
      ...at,
      ...[...side.values()].map(({ path, colors }) =>
        colors.length === 1
          ? { path, className: fill(colors[0]!) }
          : { path, className: "hl-ring", style: rings(colors) },
      ),
    ];
    return { before: highlights(before), after: highlights(after) };
  }

  function description(step: AnyStep): Description {
    try {
      return describeStep(step, { rules });
    } catch (error) {
      return [`(${(error as Error).message})`];
    }
  }
</script>

<ol class="trace">
  {#each steps as step, i (i)}
    {@const highlighted = sides(step)}
    <li class="trace-step">
      <div class="trace-head">
        <code class="rule">{step.rule}</code>
        <span class="description">
          {#each description(step) as part, j (j)}
            {#if typeof part === "string"}{part}{:else}<Math
                node={part.math}
                display={false}
              />{/if}
          {/each}
        </span>
      </div>
      <div class="transform">
        <Math node={step.before} highlights={highlighted.before} />
        <span class="arrow">→</span>
        <Math node={step.after} highlights={highlighted.after} />
      </div>
      {#if step.highlights.some((h) => h.role)}
        <div class="roles">
          {#each step.highlights as h, k (k)}
            {#if h.role}<span class={fill(k)}>{h.role}</span>{/if}
          {/each}
        </div>
      {/if}
      {#if step.substeps}
        <details class="substeps">
          <summary>
            {step.substeps.length}
            {step.substeps.length === 1 ? "substep" : "substeps"}
          </summary>
          <Self steps={step.substeps} {rules} />
        </details>
      {/if}
    </li>
  {/each}
</ol>
