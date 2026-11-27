<script lang="ts">
  // The beads laid out roughly as the math is: a fraction's slots stacked,
  // a script raised, a radical over its radicand. Each slot is a dashed
  // outline, so the strands inside stay visible. Hover a bead for its type.
  import type { Bead, Strand } from "@math-libraries/strands";
  import Self from "./MathShaped.svelte";

  let { strand }: { strand: Strand } = $props();

  const charOf = (bead: Bead) =>
    bead.type === "char" && typeof bead.properties?.value === "string"
      ? bead.properties.value
      : undefined;
  const slotOf = (bead: Bead, name: string) =>
    bead.slots?.[name] as Strand | null | undefined;
  const isStrand = (value: unknown): value is Strand =>
    Array.isArray(value) &&
    (value.length === 0 ||
      typeof (value[0] as { type?: unknown }).type === "string");
</script>

{#snippet slot(contents: Strand | null | undefined, name: string)}
  {#if contents}
    <span class="slot" title="{name} slot"><Self strand={contents} /></span>
  {/if}
{/snippet}

{#each strand as bead, i (i)}
  {@const char = charOf(bead)}
  {#if char !== undefined}
    <span class="char" class:letter={/^\p{L}$/u.test(char)}>{char}</span>
  {:else if bead.type === "fraction"}
    <span class="bead fraction" title="fraction">
      {@render slot(slotOf(bead, "numerator"), "numerator")}
      <span class="bar"></span>
      {@render slot(slotOf(bead, "denominator"), "denominator")}
    </span>
  {:else if bead.type === "subsup"}
    <span class="bead subsup" title="subsup">
      <span class="sup">{@render slot(slotOf(bead, "sup"), "sup")}</span>
      <span class="sub">{@render slot(slotOf(bead, "sub"), "sub")}</span>
    </span>
  {:else if bead.type === "radical"}
    <span class="bead radical" title="radical">
      <span class="index">{@render slot(slotOf(bead, "index"), "index")}</span>
      <span class="sign">√</span>
      <span class="radicand"
        >{@render slot(slotOf(bead, "radicand"), "radicand")}</span
      >
    </span>
  {:else}
    <span class="bead other" title={bead.type}>
      <span class="tag">{bead.type}</span>
      {#each Object.entries(bead.slots ?? {}) as [name, contents] (name)}
        {#if isStrand(contents)}{@render slot(contents, name)}{/if}
      {/each}
    </span>
  {/if}
{/each}

<style>
  .char {
    padding: 0 1px;
    font-family: "STIX Two Math", "Cambria Math", "Times New Roman", serif;
    font-size: 20px;
    line-height: 1;
    color: #1d2329;
  }
  .char.letter {
    font-style: italic;
  }
  .slot {
    display: inline-flex;
    align-items: baseline;
    min-width: 12px;
    min-height: 18px;
    padding: 1px 3px;
    border: 1px dashed #b9a3e3;
    border-radius: 4px;
  }
  .bead {
    border-radius: 5px;
    transition: background 0.1s;
  }
  .bead:hover {
    background: rgb(122 76 194 / 0.08);
  }
  .fraction {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    margin: 0 3px;
    vertical-align: middle;
  }
  .bar {
    align-self: stretch;
    height: 1.5px;
    background: #1d2329;
  }
  .subsup {
    display: inline-flex;
    flex-direction: column;
    justify-content: space-between;
    font-size: 0.7em;
    vertical-align: 0.8em;
  }
  .subsup :global(.char) {
    font-size: 14px;
  }
  .radical {
    display: inline-flex;
    align-items: flex-end;
  }
  .radical .index {
    margin-bottom: 0.9em;
    font-size: 0.7em;
  }
  .sign {
    font-size: 22px;
  }
  .radicand {
    border-top: 1.5px solid #1d2329;
  }
  .other {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 4px;
    border: 1px solid #e2d8f3;
  }
  .tag {
    font-size: 10px;
    color: #7a4cc2;
  }
</style>
