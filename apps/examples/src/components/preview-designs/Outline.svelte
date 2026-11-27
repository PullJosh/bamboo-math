<script lang="ts">
  // An outline, as a file tree: one node per row, children indented under
  // guide lines, groups as their own quiet rows.
  import Self from "./Outline.svelte";
  import type { TreeNode } from "./model";

  let { nodes }: { nodes: readonly TreeNode[] } = $props();
</script>

<ul class="outline">
  {#each nodes as node, i (i)}
    <li>
      <div class="row">
        <span class="label {node.tone}" class:literal={node.literal}
          >{node.label}</span
        >
        {#if node.label !== node.type}<span class="type">{node.type}</span>{/if}
        {#each node.details as [key, value] (key)}
          <span class="detail">{key}: {value}</span>
        {/each}
      </div>
      {#each node.groups as group (group.name)}
        {#if group.implicit}
          <Self nodes={group.children} />
        {:else}
          <ul class="outline">
            <li>
              <div class="row group">
                {group.name}{#if group.absent}<span class="absent">
                    none</span
                  >{/if}
              </div>
              {#if !group.absent}<Self nodes={group.children} />{/if}
            </li>
          </ul>
        {/if}
      {/each}
    </li>
  {/each}
</ul>

<style>
  .outline {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .outline .outline {
    margin-left: 7px;
    padding-left: 12px;
    border-left: 1px solid #e3e6ea;
  }
  .row {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 1px 0;
    font-size: 12.5px;
    line-height: 1.5;
  }
  .label {
    font-weight: 600;
    color: #1d2329;
  }
  .label.bead:not(.literal) {
    color: #7a4cc2;
  }
  .label.struct:not(.literal) {
    color: #2d70b3;
  }
  .label.literal {
    font-family: "STIX Two Math", "Cambria Math", "Times New Roman", serif;
    font-size: 15px;
    font-weight: 400;
  }
  .type,
  .detail {
    font-size: 11px;
    color: #9aa1a9;
  }
  .group {
    font-size: 11px;
    font-style: italic;
    color: #9aa1a9;
  }
  .absent {
    color: #c3c8ce;
  }
</style>
