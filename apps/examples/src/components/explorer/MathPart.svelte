<script module lang="ts">
  const { writers } = resolveGrammar([defaultGrammar()]);
</script>

<script lang="ts">
  // A node shown as math: written as beads by the strands grammar's
  // writers, and drawn as static math, which takes no tab stop. Where no
  // writer writes part of it yet (relations and sets, for now), it's shown
  // as text instead.
  import { MathStatic } from "@bamboo-math/input-svelte";
  import "@bamboo-math/input/fonts/stix-two.css";
  import {
    defaultGrammar,
    resolveGrammar,
    writeStrand,
  } from "@bamboo-math/strands";
  import type { Node } from "@bamboo-math/structs";
  import { context, show } from "./diagnose";

  let { node }: { node: Node } = $props();

  const written = $derived(writeStrand(node, writers, context));
  const text = $derived(show(node));
</script>

{#if written.issues.length === 0}
  <span class="math-part">
    <MathStatic
      value={written.result}
      structsContext={context}
      font="stix-two"
    />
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
    font-size: 1.15rem;
  }
  .unwritten {
    font-family: "stix-two", serif;
    font-size: 1.15rem;
  }
</style>
