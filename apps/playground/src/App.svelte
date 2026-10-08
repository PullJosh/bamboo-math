<script lang="ts">
  import Play from "./Play.svelte";
  import Review from "./Review.svelte";
  import Settings from "./Settings.svelte";
  import ComputeExamples from "./compute/Examples.svelte";
  import StructsExamples from "./structs/Examples.svelte";
  import {
    currentPackage,
    currentTab,
    navigate,
    packages,
    route,
  } from "./route.svelte.js";

  $effect(() => {
    document.title = `${currentPackage().name} · playground`;
  });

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

<header class="top" data-flush={currentTab().flush}>
  <select
    class="package-picker"
    aria-label="Package"
    value={route.package}
    onchange={(event) =>
      navigate({
        package: event.currentTarget.value,
        tab: packages.find((p) => p.id === event.currentTarget.value)!.tabs[0]!
          .id,
      })}
  >
    {#each packages as pkg (pkg.id)}
      <option value={pkg.id}>{pkg.name}</option>
    {/each}
  </select>
  <div class="tabs" role="tablist">
    {#each currentPackage().tabs as tab (tab.id)}
      <button
        type="button"
        role="tab"
        class="tab"
        aria-selected={route.tab === tab.id}
        onclick={() => navigate({ tab: tab.id })}
      >
        {tab.label}
      </button>
    {/each}
  </div>
  {#if route.package === "input"}
    <Settings />
  {/if}
</header>

{#if route.package === "structs"}
  <StructsExamples />
{:else if route.package === "compute"}
  <ComputeExamples />
{:else if route.tab === "review"}
  <Review />
{:else}
  <Play />
{/if}
