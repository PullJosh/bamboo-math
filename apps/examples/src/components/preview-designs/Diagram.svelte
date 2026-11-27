<script lang="ts">
  // A node-link tree, top down, as expression trees are drawn in books: each
  // node its label, lines down to its children, a group's name on the line
  // when it says something.
  import Self from "./Diagram.svelte";
  import type { TreeNode } from "./model";

  let { node, edge }: { node: TreeNode; edge?: string } = $props();

  const children = $derived(
    node.groups.flatMap((group) =>
      group.absent
        ? []
        : group.children.map((child) => ({
            child,
            edge: group.implicit ? undefined : group.name,
          })),
    ),
  );
</script>

<div class="branch">
  {#if edge}<span class="edge">{edge}</span>{/if}
  <span
    class="node {node.tone}"
    class:literal={node.literal}
    title={node.label === node.type ? undefined : node.type}
  >
    {node.label}
  </span>
  {#if children.length > 0}
    <div class="children" class:single={children.length === 1}>
      {#each children as { child, edge: name }, i (i)}
        <div class="child">
          <Self node={child} edge={name} />
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .branch {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .node {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 26px;
    height: 26px;
    padding: 0 7px;
    border: 1px solid #d9dee4;
    border-radius: 13px;
    background: #fff;
    box-sizing: border-box;
    font-size: 12px;
    font-weight: 600;
    color: #2d70b3;
    white-space: nowrap;
  }
  .node.bead {
    color: #7a4cc2;
  }
  .node.literal {
    border-color: transparent;
    background: #f1f3f6;
    font-family: "STIX Two Math", "Cambria Math", "Times New Roman", serif;
    font-size: 16px;
    font-weight: 400;
    color: #1d2329;
  }
  .edge {
    margin-bottom: 2px;
    font-size: 10px;
    color: #9aa1a9;
  }
  .children {
    display: flex;
    gap: 6px;
    padding-top: 16px;
  }
  .child {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 12px;
  }
  /* The line down from the parent, across the children, and down to each. */
  .child::before {
    content: "";
    position: absolute;
    top: 0;
    left: 50%;
    height: 12px;
    border-left: 1px solid #cfd4da;
  }
  .child::after {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    border-top: 1px solid #cfd4da;
  }
  .child:first-child::after {
    left: 50%;
  }
  .child:last-child::after {
    right: 50%;
  }
  .single > .child::after {
    display: none;
  }
  .children {
    position: relative;
  }
  .children::before {
    content: "";
    position: absolute;
    top: 0;
    left: 50%;
    height: 16px;
    border-left: 1px solid #cfd4da;
  }
</style>
