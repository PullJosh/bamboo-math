<script module lang="ts">
  const { writers } = resolveGrammar([defaultGrammar()]);
</script>

<script lang="ts">
  // A node shown as math: written as beads by the strands grammar's
  // writers, in an input that can't be edited. Where no writer writes part
  // of it yet (relations and sets, for now), it's shown as text instead.
  //
  // The input has no read-only mode yet, so this one is made inert, as the
  // graphing calculator's key-point labels are; the wrapper gives the math
  // as text to screen readers in its place.
  import { MathInput } from "@math-libraries/input-svelte";
  import "@math-libraries/input/fonts/stix-two.css";
  import {
    defaultGrammar,
    resolveGrammar,
    writeStrand,
  } from "@math-libraries/strands";
  import type { Node } from "@math-libraries/structs";
  import { context, show } from "./diagnose";

  let { node }: { node: Node } = $props();

  const written = $derived(writeStrand(node, writers, context));
  const text = $derived(show(node));
</script>

{#if written.issues.length === 0}
  <span class="math-part" role="img" aria-label={text}>
    <span inert>
      <MathInput
        value={written.result}
        element="span"
        class="math"
        font="stix-two"
      />
    </span>
  </span>
{:else}
  <span
    class="unwritten"
    title="Shown as text: no writer writes {[
      ...new Set(written.issues.map((i) => i.node.kind)),
    ].join(', ')} yet">{text}</span
  >
{/if}

<style>
  .math-part {
    display: inline-block;
    vertical-align: middle;
  }
  /* Without the input's border and box, since it isn't edited here. */
  .math-part :global(.math) {
    display: inline-flex;
    min-width: 0;
    width: auto;
    padding: 0;
    border: none;
    background: none;
    font-size: 1.15rem;
  }
  .unwritten {
    font-family: "stix-two", serif;
    font-size: 1.15rem;
  }
</style>
