<script lang="ts" module>
  // Told apart by shape alone, so the view keeps up as structs change: a
  // node is an object with a string `kind`, and its fields holding nodes are
  // its children.
  const isNode = (value: unknown): value is { kind: string } =>
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { kind?: unknown }).kind === "string";

  const holdsNodes = (value: unknown): value is unknown[] =>
    Array.isArray(value) && value.length > 0 && value.every(isNode);

  function partsOf(node: Record<string, unknown>) {
    const properties: [string, unknown][] = [];
    const children: [string, unknown[]][] = [];
    for (const [key, value] of Object.entries(node)) {
      if (key === "kind") continue;
      if (isNode(value)) children.push([key, [value]]);
      else if (holdsNodes(value)) children.push([key, value]);
      else properties.push([key, value]);
    }
    return { properties, children };
  }

  const show = (value: unknown) => JSON.stringify(value);
</script>

<script lang="ts">
  // A struct as the data it is: each node a rectangle with its kind, its
  // other fields, and the nodes it holds.
  import Self from "./StructView.svelte";

  let { node }: { node: unknown } = $props();
</script>

{#if isNode(node)}
  {@const { properties, children } = partsOf(node as Record<string, unknown>)}
  <div class="tree-node struct" class:leaf={children.length === 0}>
    <div class="tree-head">
      <span class="tree-kind">{node.kind}</span>
      {#each properties as [key, value] (key)}
        <span class="tree-prop">
          <span class="tree-key">{key}</span>
          <span class="tree-value">{show(value)}</span>
        </span>
      {/each}
    </div>
    {#each children as [key, nodes] (key)}
      <div class="field">
        <span class="field-name">{key}</span>
        <div class="children">
          {#each nodes as child, i (i)}
            <Self node={child} />
          {/each}
        </div>
      </div>
    {/each}
  </div>
{:else}
  <div class="tree-node invalid">not a struct: {show(node)}</div>
{/if}

<style>
  .field {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin-top: 4px;
  }
  .field-name {
    flex: none;
    padding-top: 5px;
    font-size: 10px;
    color: #8a94a0;
  }
  .children {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 4px;
  }
  .invalid {
    color: #c22;
    font-size: 11px;
  }
</style>
