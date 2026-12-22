<script module lang="ts">
  const { writers } = resolveGrammar([defaultGrammar()]);
</script>

<script lang="ts">
  // A node shown as math: written as beads by the strands grammar's
  // writers, and drawn as static math, which takes no tab stop. A part no
  // writer writes is left out of it, and logged so it can be reported to
  // strands.
  import { MathStatic } from "@bamboo-math/input-svelte";
  import "@bamboo-math/input/fonts/stix-two.css";
  import {
    defaultGrammar,
    resolveGrammar,
    writeStrand,
  } from "@bamboo-math/strands";
  import type { Node } from "@bamboo-math/structs";
  import { context } from "./diagnose";

  let { node }: { node: Node } = $props();

  const written = $derived(writeStrand(node, writers, context));
  $effect(() => {
    for (const issue of written.issues) {
      console.warn("Not written as math:", issue);
    }
  });
</script>

<MathStatic value={written.result} structsContext={context} font="stix-two" />
