<script lang="ts">
  // Chars as their characters, each a tile; only beads with slots get a
  // container, named by a small tag, with their slots inside. A strand is
  // underlined, so where each strand starts and ends stays visible.
  import type { Bead, Strand } from "@math-libraries/strands";
  import Self from "./GlyphStrand.svelte";

  let { strand }: { strand: Strand } = $props();

  const charOf = (bead: Bead) =>
    bead.type === "char" && typeof bead.properties?.value === "string"
      ? bead.properties.value
      : undefined;
  const isStrand = (value: unknown): value is Strand =>
    Array.isArray(value) &&
    (value.length === 0 ||
      typeof (value[0] as { type?: unknown }).type === "string");
  const itemStrands = (value: unknown): [string, unknown][] =>
    (value as unknown[]).flatMap((item, i) =>
      Array.isArray(item)
        ? item.flatMap((cell, j) =>
            Object.entries(cell as object).map(
              ([n, c]) => [`${i + 1},${j + 1} ${n}`, c] as [string, unknown],
            ),
          )
        : Object.entries(item as object).map(
            ([n, c]) => [`${i + 1} ${n}`, c] as [string, unknown],
          ),
    );
</script>

{#snippet slot(name: string, contents: unknown)}
  <span class="slot">
    <span class="slot-name">{name}</span>
    {#if contents === null || contents === undefined}
      <span class="absent">—</span>
    {:else if isStrand(contents)}
      <Self strand={contents} />
    {:else}
      <span class="items">
        {#each itemStrands(contents) as [n, c] (n)}{@render slot(n, c)}{/each}
      </span>
    {/if}
  </span>
{/snippet}

<span class="strand" class:empty={strand.length === 0}>
  {#each strand as bead, i (i)}
    {@const char = charOf(bead)}
    {#if char !== undefined}
      <span class="glyph" title="char">{char}</span>
    {:else}
      <span class="bead" title={bead.type}>
        <span class="tag">{bead.type}</span>
        <span class="slots">
          {#each Object.entries(bead.slots ?? {}) as [name, contents] (name)}
            {@render slot(name, contents)}
          {/each}
        </span>
      </span>
    {/if}
  {/each}
</span>

<style>
  .strand {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    padding: 0 2px 3px;
    border-bottom: 2px solid #e2d8f3;
    border-radius: 0 0 3px 3px;
    vertical-align: bottom;
  }
  .strand.empty {
    min-width: 14px;
    min-height: 18px;
  }
  .glyph {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 26px;
    padding: 0 3px;
    border-radius: 4px;
    background: #f5f2fb;
    font-family: "STIX Two Math", "Cambria Math", "Times New Roman", serif;
    font-size: 18px;
    color: #1d2329;
  }
  .bead {
    display: inline-flex;
    flex-direction: column;
    gap: 3px;
    padding: 3px 6px 5px;
    border: 1px solid #e2d8f3;
    border-radius: 6px;
    background: #fff;
  }
  .tag {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.03em;
    color: #7a4cc2;
  }
  .slots {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .slot {
    display: flex;
    align-items: flex-end;
    gap: 6px;
  }
  .slot-name {
    padding-bottom: 6px;
    font-size: 10px;
    color: #9aa1a9;
  }
  .items {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .absent {
    padding-bottom: 4px;
    color: #c3c8ce;
  }
</style>
