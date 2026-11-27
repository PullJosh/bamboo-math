<script lang="ts">
  // Nested boxes, lighter: a node's label leads, a group is named only when
  // its name says something, and depth is shaded. Every bead, a char too,
  // has a thin box, and every strand (a slot's contents) a dotted one.
  // Inside an `InspectArea`, each box shows its code on hover.
  import { useInspect } from "../shared/inspect.svelte";
  import Self from "./LightNest.svelte";
  import type { TreeNode } from "./model";

  let { node, depth = 0 }: { node: TreeNode; depth?: number } = $props();

  const inspect = useInspect();
</script>

{#if node.groups.length === 0}
  <span
    class="leaf {node.tone}"
    class:literal={node.literal}
    title={node.type}
    {@attach inspect(node.target)}
    >{node.label}{#each node.details as [key, value] (key)}<span class="detail"
        >{key} {value}</span
      >{/each}</span
  >
{:else}
  <span
    class="nest {node.tone}"
    class:odd={depth % 2 === 1}
    {@attach inspect(node.target)}
  >
    <span class="head">
      <span class="label">{node.label}</span>
      {#if node.label !== node.type}<span class="type">{node.type}</span>{/if}
      {#each node.details as [key, value] (key)}
        <span class="detail">{key} {value}</span>
      {/each}
    </span>
    <span class="groups">
      {#each node.groups as group (group.name)}
        <span class="group">
          {#if !group.implicit}<span class="name">{group.name}</span>{/if}
          {#if group.absent}
            <span class="absent">—</span>
          {:else if group.strand}
            <span
              class="children strand"
              {@attach inspect({ kind: "strand", value: group.strand })}
            >
              {#each group.children as child, i (i)}
                <Self node={child} depth={depth + 1} />
              {/each}
            </span>
          {:else}
            <span class="children">
              {#each group.children as child, i (i)}
                <Self node={child} depth={depth + 1} />
              {/each}
            </span>
          {/if}
        </span>
      {/each}
    </span>
  </span>
{/if}

<style>
  .nest {
    display: inline-flex;
    flex-direction: column;
    gap: 4px;
    padding: 4px 7px 6px;
    border-radius: 7px;
    background: #f1f3f6;
    vertical-align: top;
  }
  .nest.odd {
    background: #fff;
    box-shadow: inset 0 0 0 1px #e8ebef;
  }
  .head {
    display: flex;
    align-items: baseline;
    gap: 6px;
    font-size: 12px;
  }
  .label {
    font-weight: 600;
    color: #1d2329;
  }
  .bead > .head .label {
    color: #7a4cc2;
  }
  .struct > .head .label {
    color: #2d70b3;
  }
  .type,
  .detail {
    font-size: 10.5px;
    color: #9aa1a9;
  }
  .groups {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .group {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }
  .name {
    min-width: 0;
    font-size: 10.5px;
    color: #9aa1a9;
  }
  .children {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 4px;
  }
  /* Every leaf is a white box with a thin outline, so it shows on the
     shaded boxes and the white ones alike. */
  .leaf {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 5px;
    background: #fff;
    box-shadow: inset 0 0 0 1px #dde2e8;
    font-family: "STIX Two Math", "Cambria Math", "Times New Roman", serif;
    font-size: 16px;
    line-height: 1.3;
    color: #1d2329;
  }
  /* A bead's box, and a strand's dotted one. */
  .nest.bead,
  .nest.item,
  .leaf.bead {
    box-shadow: inset 0 0 0 1px #ddd3ee;
  }
  .strand {
    min-width: 14px;
    min-height: 24px;
    padding: 3px;
    border: 1.5px dotted #b9a3e3;
    border-radius: 6px;
    box-sizing: border-box;
  }
  .leaf .detail {
    margin-left: 4px;
    font-family: system-ui, sans-serif;
  }
  .absent {
    color: #c3c8ce;
  }
</style>
