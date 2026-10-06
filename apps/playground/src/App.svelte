<script lang="ts">
  import Play from "./Play.svelte";
  import Review from "./Review.svelte";
  import Settings from "./Settings.svelte";
  import { saved, type Saved } from "./store.svelte.js";

  const tabs: { mode: Saved["mode"]; label: string }[] = [
    { mode: "review", label: "Review scenarios" },
    { mode: "play", label: "Free play" },
  ];

  // Buttons keep focus after a click; drop it so Space and Enter don't
  // re-trigger them while the reviewer is using the keyboard.
  function onclick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    const active = document.activeElement;
    if (target.closest("button") && active instanceof HTMLButtonElement) {
      active.blur();
    }
  }
</script>

<svelte:document {onclick} />

<header class="top" data-mode={saved.mode}>
  <h1>Caret playground</h1>
  <div class="tabs" role="tablist">
    {#each tabs as tab (tab.mode)}
      <button
        type="button"
        role="tab"
        class="tab"
        aria-selected={saved.mode === tab.mode}
        onclick={() => (saved.mode = tab.mode)}
      >
        {tab.label}
      </button>
    {/each}
  </div>
  <Settings />
</header>

{#if saved.mode === "review"}
  <Review />
{:else}
  <Play />
{/if}
