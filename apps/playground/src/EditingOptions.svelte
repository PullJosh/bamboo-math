<script lang="ts">
  import type { InputOptions } from "@math-libraries/input";
  import type { SwitchedOption } from "./store.svelte.js";

  // The input author's editing options. With `onchange`, a switch for each
  // one; without, just the ones that are set, since the rest are off.

  let {
    options,
    onchange,
  }: {
    options: InputOptions;
    onchange?: (name: SwitchedOption, on: boolean) => void;
  } = $props();

  const names: SwitchedOption[] = ["leftRightThroughColumns", "upDownToEdges"];
  const shown = $derived(
    onchange ? names : names.filter((name) => options[name] !== undefined),
  );
</script>

{#if shown.length > 0}
  <div class="options">
    <span class="options-title">Editing options</span>
    {#each shown as name (name)}
      {@const value = options[name]}
      {#if onchange}
        <label class={["option", { on: value }]}>
          <input
            type="checkbox"
            checked={value ?? false}
            onchange={(event) => {
              onchange(name, event.currentTarget.checked);
              event.currentTarget.blur();
            }}
          />
          <code>{name}</code>
        </label>
      {:else}
        <span class={["option", { on: value }]}>
          <code>{name}</code>
          {value ? "on" : "off"}
        </span>
      {/if}
    {/each}
  </div>
{/if}
