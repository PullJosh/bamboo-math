<script lang="ts">
  // One line, like text: chars as their characters, and a bead with slots
  // as its type and brackets around its slots, tinted by depth.
  import Self from "./Ribbon.svelte";
  import type { TreeNode } from "./model";

  let { nodes, depth = 0 }: { nodes: readonly TreeNode[]; depth?: number } =
    $props();

  const tints = ["#7a4cc2", "#2d70b3", "#3a9160", "#b35c00"];
  const tint = $derived(tints[depth % tints.length]);
</script>

{#each nodes as node, i (i)}
  {#if node.literal && node.groups.length === 0}
    <span class="char">{node.label}</span>
  {:else}
    <span class="bead" title={node.type}
      ><span class="type" style:color={tint}>{node.label}</span><span
        class="bracket"
        style:color={tint}>⟨</span
      >{#each node.groups as group, g (group.name)}{#if g > 0}<span
            class="sep"
            style:color={tint}>,</span
          >{/if}<span class="name">{group.name}</span>{#if group.absent}<span
            class="absent">∅</span
          >{:else}<Self
            nodes={group.children}
            depth={depth + 1}
          />{/if}{/each}<span class="bracket" style:color={tint}>⟩</span></span
    >
  {/if}
{/each}

<style>
  .char {
    padding: 0 1px;
    font-family: "STIX Two Math", "Cambria Math", "Times New Roman", serif;
    font-size: 18px;
    color: #1d2329;
  }
  .bead {
    border-radius: 4px;
  }
  .bead:hover {
    background: rgb(122 76 194 / 0.08);
  }
  .type {
    font-size: 11px;
    font-weight: 600;
  }
  .bracket {
    font-size: 18px;
  }
  .sep {
    margin-right: 4px;
  }
  .name {
    margin-right: 3px;
    font-size: 10px;
    color: #9aa1a9;
  }
  .absent {
    color: #c3c8ce;
  }
</style>
