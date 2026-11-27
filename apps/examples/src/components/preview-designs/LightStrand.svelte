<script lang="ts">
  // A whole strand in design B: its beads in a dotted box, which shows the
  // strand's code on hover as its beads' boxes show theirs.
  import type { Strand } from "@math-libraries/strands";
  import { useInspect } from "../shared/inspect.svelte";
  import LightNest from "./LightNest.svelte";
  import type { TreeNode } from "./model";

  let { strand, beads }: { strand: Strand; beads: readonly TreeNode[] } =
    $props();

  const inspect = useInspect();
</script>

<span class="light-strand" {@attach inspect({ kind: "strand", value: strand })}>
  {#each beads as bead, i (i)}<LightNest node={bead} />{/each}
</span>

<style>
  .light-strand {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 4px;
    padding: 3px;
    border: 1.5px dotted #b9a3e3;
    border-radius: 6px;
  }
</style>
