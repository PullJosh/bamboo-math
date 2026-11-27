<script lang="ts">
  // One line of text, Lisp style: `(= y (+ …))`. Parentheses are tinted by
  // depth, and hovering a node lights up everything in it.
  import Self from "./SExpression.svelte";
  import type { TreeNode } from "./model";

  let { node, depth = 0 }: { node: TreeNode; depth?: number } = $props();

  const tints = ["#2d70b3", "#7a4cc2", "#3a9160", "#b35c00", "#b0352a"];
  const tint = $derived(tints[depth % tints.length]);
</script>

{#if node.groups.length === 0 && node.details.length === 0}
  <span class="atom" class:literal={node.literal} title={node.type}
    >{node.label}</span
  >
{:else}
  <span class="list" title={node.type}
    ><span class="paren" style:color={tint}>(</span><span
      class="head {node.tone}">{node.label}</span
    >{#each node.details as [key, value] (key)}
      <span class="detail">:{key} {value}</span
      >{/each}{#each node.groups as group (group.name)}{#if !group.implicit}
        <span class="key">{group.name}:</span>{/if}{#if group.absent}
        <span class="absent">∅</span
        >{:else}{#each group.children as child, i (i)}
          <Self node={child} depth={depth + 1} />{/each}{/if}{/each}<span
      class="paren"
      style:color={tint}>)</span
    ></span
  >
{/if}

<style>
  /* Space before each item in a list, after its head. */
  .list :global(:is(.list, .atom, .key, .detail, .absent)) {
    margin-left: 0.6ch;
  }
  .list :global(.key + :is(.list, .atom)) {
    margin-left: 0.2ch;
  }
  .list {
    border-radius: 4px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    line-height: 1.9;
  }
  .list:hover {
    background: rgb(45 112 179 / 0.08);
  }
  .paren {
    font-weight: 600;
  }
  .head {
    margin-right: 2px;
    font-weight: 600;
  }
  .head.bead {
    color: #7a4cc2;
  }
  .head.struct {
    color: #2d70b3;
  }
  .atom {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px;
    color: #1d2329;
  }
  .atom.literal {
    font-family: "STIX Two Math", "Cambria Math", "Times New Roman", serif;
    font-size: 15px;
  }
  .key,
  .detail {
    font-size: 11px;
    color: #9aa1a9;
  }
  .absent {
    color: #c3c8ce;
  }
</style>
