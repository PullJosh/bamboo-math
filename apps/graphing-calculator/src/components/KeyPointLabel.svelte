<script lang="ts">
  // A key point's coordinates, or a number's value on the number line, shown as
  // static math: exact where compute knows them, as π/2, and to 4 places where
  // it doesn't. Static math takes no tab stop, and screen readers hear it as an
  // input reads it.
  import { MathStatic } from "@bamboo-math/input-svelte";
  import "@bamboo-math/input/fonts/stix-two.css";
  import {
    defaultGrammar,
    resolveGrammar,
    writeStrand,
    type Strand,
  } from "@bamboo-math/strands";
  import type { Node } from "@bamboo-math/structs";
  import { rowContext as context } from "@bamboo-math/graph";
  import { chars } from "./strands";

  interface Props {
    x: number;
    /** Nothing for a number on the number line. */
    y?: number;
    exactX: Node | undefined;
    exactY?: Node;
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

  const value = $derived(
    y === undefined
      ? coordinate(x, exactX)
      : [
          ...chars("("),
          ...coordinate(x, exactX),
          ...chars(","),
          ...coordinate(y, exactY),
          ...chars(")"),
        ],
  );
</script>

<div class="label" style:left="{left}px" style:top="{top}px">
  <MathStatic {value} structsContext={context} font="stix-two" />
</div>

<style>
  .label {
    position: absolute;
    transform: translate(12px, calc(-100% - 10px));
    padding: 0.3rem 0.6rem;
    border-radius: 0.375rem;
    background: light-dark(rgba(255, 255, 255, 0.95), rgba(46, 46, 46, 0.97));
    box-shadow: 0 1px 5px rgba(0, 0, 0, 0.25);
    pointer-events: none;
    white-space: nowrap;
    font-size: 1.4rem;
  }
</style>
