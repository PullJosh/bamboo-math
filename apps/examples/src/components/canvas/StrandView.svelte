<script lang="ts" module>
  import type { Bead, SlotArrayItem, Strand } from "@math-libraries/strands";

  const isBead = (value: unknown): value is Bead =>
    typeof value === "object" &&
    value !== null &&
    typeof (value as Bead).type === "string" &&
    typeof (value as Bead).slots === "object";

  /** A slot's contents told apart by their shape. */
  type Contents =
    | { shape: "absent" }
    | { shape: "strand"; strand: Strand }
    | { shape: "array"; items: SlotArrayItem[] }
    | { shape: "grid"; rows: SlotArrayItem[][] };

  function contentsOf(value: unknown): Contents {
    if (value === null || value === undefined) return { shape: "absent" };
    const list = value as unknown[];
    if (list.length === 0 || isBead(list[0])) {
      return { shape: "strand", strand: list as Strand };
    }
    if (Array.isArray(list[0])) {
      return { shape: "grid", rows: list as SlotArrayItem[][] };
    }
    return { shape: "array", items: list as SlotArrayItem[] };
  }

  const show = (value: unknown) => JSON.stringify(value);
</script>

<script lang="ts">
  // A strand as the data it is: each bead a rectangle with its bead type,
  // its properties and its slots, each slot a strand of its own.
  import Self from "./StrandView.svelte";

  let { strand }: { strand: Strand } = $props();
</script>

{#snippet item(slots: SlotArrayItem)}
  <div class="item">
    {#each Object.entries(slots) as [name, contents] (name)}
      {@render slot(name, contents)}
    {/each}
  </div>
{/snippet}

{#snippet slot(name: string, value: unknown)}
  {@const contents = contentsOf(value)}
  <div class="slot" class:absent={contents.shape === "absent"}>
    <span class="slot-name">{name}</span>
    {#if contents.shape === "absent"}
      <span class="null">null</span>
    {:else if contents.shape === "strand"}
      <Self strand={contents.strand} />
    {:else if contents.shape === "array"}
      <div class="items">
        {#each contents.items as slots, i (i)}
          {@render item(slots)}
        {/each}
      </div>
    {:else}
      <div
        class="grid"
        style:grid-template-columns="repeat({contents.rows[0]?.length ?? 1},
        auto)"
      >
        {#each contents.rows as cells, r (r)}
          {#each cells as slots, c (c)}
            {@render item(slots)}
          {/each}
        {/each}
      </div>
    {/if}
  </div>
{/snippet}

<div class="tree-strand" class:empty={strand.length === 0}>
  {#each strand as bead, i (i)}
    {#if isBead(bead)}
      {@const properties = Object.entries(bead.properties ?? {})}
      {@const slots = Object.entries(bead.slots ?? {})}
      <div class="tree-node bead" class:leaf={slots.length === 0}>
        <div class="tree-head">
          <span class="tree-kind">{bead.type}</span>
          {#each properties as [key, value] (key)}
            <span class="tree-prop">
              <span class="tree-key">{key}</span>
              <span class="tree-value">{show(value)}</span>
            </span>
          {/each}
        </div>
        {#if slots.length > 0}
          <div class="slots">
            {#each slots as [name, contents] (name)}
              {@render slot(name, contents)}
            {/each}
          </div>
        {/if}
      </div>
    {:else}
      <div class="tree-node invalid">not a bead: {show(bead)}</div>
    {/if}
  {/each}
</div>

<style>
  .tree-strand {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 4px;
    padding: 4px;
    border: 1px dashed #cfd6de;
    border-radius: 6px;
    min-height: 22px;
    min-width: 22px;
    box-sizing: border-box;
  }
  .empty {
    background: repeating-linear-gradient(
      -45deg,
      transparent 0 3px,
      #f1f3f5 3px 6px
    );
  }
  .slots {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 4px;
  }
  .slot {
    display: flex;
    align-items: flex-start;
    gap: 6px;
  }
  .slot-name {
    flex: none;
    padding-top: 5px;
    min-width: 0;
    font-size: 10px;
    color: #8a94a0;
  }
  .absent .slot-name {
    padding-top: 0;
  }
  .null {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 10px;
    color: #b3b9c0;
  }
  .items {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .grid {
    display: grid;
    gap: 4px;
  }
  .item {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 4px;
    border-radius: 5px;
    background: #f4f6f8;
  }
  .invalid {
    color: #c22;
    font-size: 11px;
  }
</style>
