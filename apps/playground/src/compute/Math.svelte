<script module lang="ts">
  const { writers } = resolveGrammar([defaultGrammar()]);
</script>

<script lang="ts">
  // A node drawn as the input draws it: written as beads by the default
  // grammar's writers, and shown as static math. Where no writer writes part
  // of it yet, it's shown as its debug string instead, as structs prints it.
  import { MathStatic } from "@bamboo-math/input-svelte";
  import "@bamboo-math/input/dom/defaults.css";
  import {
    defaultGrammar,
    resolveGrammar,
    writeStrand,
  } from "@bamboo-math/strands";
  import { toDebugString, type Node } from "@bamboo-math/structs";

  let { node }: { node: Node } = $props();

  const written = $derived(writeStrand(node, writers, {}));
</script>

{#if written.issues.length === 0}
  <div class="computed"><MathStatic value={written.result} /></div>
{:else}
  <code
    class="computed unwritten"
    title="Shown as toDebugString: no writer writes {[
      ...new Set(written.issues.map((i) => i.node.kind)),
    ].join(', ')} yet">{toDebugString(node)}</code
  >
{/if}
