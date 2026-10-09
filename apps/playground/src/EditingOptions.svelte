<script lang="ts">
  import type { InputOptions } from "@math-libraries/input";
  import type { BackspaceMode, SwitchedOption } from "./store.svelte.js";

  // The input author's editing options. With `onchange`, a control for each
  // one; without, just the ones that are set, since the rest are defaults.

  let {
    options,
    onchange,
    onmodechange,
  }: {
    options: InputOptions;
    onchange?: (name: SwitchedOption, on: boolean) => void;
    onmodechange?: (mode: BackspaceMode) => void;
  } = $props();

  const names: SwitchedOption[] = ["leftRightThroughColumns", "upDownToEdges"];
  const modes: BackspaceMode[] = ["move", "delete"];
  const shown = $derived(
    onchange ? names : names.filter((name) => options[name] !== undefined),
  );
  const showMode = $derived(
    onmodechange !== undefined || options.backspaceAndDelete !== undefined,
  );
</script>

{#if shown.length > 0 || showMode}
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
    {#if showMode}
      {@const mode = options.backspaceAndDelete ?? "move"}
      {#if onmodechange}
        <label class={["option", { on: mode !== "move" }]}>
          <code>backspaceAndDelete</code>
          <select
            value={mode}
            onchange={(event) => {
              onmodechange(event.currentTarget.value as BackspaceMode);
              event.currentTarget.blur();
            }}
          >
            {#each modes as option (option)}
              <option value={option}>{option}</option>
            {/each}
          </select>
        </label>
      {:else}
        <span class={["option", { on: mode !== "move" }]}>
          <code>backspaceAndDelete</code>
          {mode}
        </span>
      {/if}
    {/if}
  </div>
{/if}
