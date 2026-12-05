<script lang="ts">
  // A key point's coordinates, shown as math in an input that can't be
  // edited: exact where compute knows them, as π/2, and to 4 places where it
  // doesn't.
  //
  // The input has no read-only mode yet, so this one is made inert: it can't
  // be focused, clicked or typed in. The wrapper gives the coordinates as
  // text to screen readers in its place, since inert content is hidden from
  // them too.
  import { MathInput } from "@math-libraries/input-svelte";
  import "@math-libraries/input/fonts/stix-two.css";
  import {
    defaultGrammar,
    resolveGrammar,
    writeStrand,
    type Strand,
  } from "@math-libraries/strands";
  import type { Node } from "@math-libraries/structs";
  import { context } from "./interpret";
  import { chars } from "./strands";

  interface Props {
    x: number;
    y: number;
    exactX: Node | undefined;
    exactY: Node | undefined;
    /** Where the point is on the graph, in pixels. */
    left: number;
    top: number;
  }

  let { x, y, exactX, exactY, left, top }: Props = $props();

  /** A coordinate to 4 places, with a minus sign. */
  const decimal = (value: number) =>
    String(Number(value.toFixed(4)) + 0).replace("-", "−");

  const { writers } = resolveGrammar([defaultGrammar()]);

  /** A coordinate's beads: exact when it's known and can be written. */
  function coordinate(value: number, exact: Node | undefined): Strand {
    const written = exact && writeStrand(exact, writers, context);
    return written && written.issues.length === 0
      ? written.result
      : chars(decimal(value));
  }

  const value = $derived([
    ...chars("("),
    ...coordinate(x, exactX),
    ...chars(","),
    ...coordinate(y, exactY),
    ...chars(")"),
  ]);
</script>

<div
  class="label"
  style:left="{left}px"
  style:top="{top}px"
  role="img"
  aria-label="Point at {decimal(x)}, {decimal(y)}"
>
  <div inert>
    <MathInput {value} element="div" class="math" font="stix-two" />
  </div>
</div>

<style>
  .label {
    position: absolute;
    transform: translate(12px, calc(-100% - 10px));
    padding: 0.3rem 0.6rem;
    border-radius: 0.375rem;
    background: rgba(255, 255, 255, 0.95);
    box-shadow: 0 1px 5px rgba(0, 0, 0, 0.25);
    pointer-events: none;
    white-space: nowrap;
  }
  /* Without the input's border and box, since it isn't edited here. */
  .label :global(.math) {
    display: inline-block;
    min-width: 0;
    width: auto;
    padding: 0;
    border: none;
    background: none;
    font-size: 1.4rem;
  }
</style>
