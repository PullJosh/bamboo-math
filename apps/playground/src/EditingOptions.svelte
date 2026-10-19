<script lang="ts">
  import type { InputOptions } from "@math-libraries/input";
  import type {
    ChosenOption,
    Choices,
    SwitchedOption,
  } from "./store.svelte.js";

  // The input author's editing options. With `onchange` and `onchoose`, a
  // control for each one; without, just the ones that are set, since the
  // rest are defaults.

  let {
    options,
    onchange,
    onchoose,
  }: {
    options: InputOptions;
    onchange?: (name: SwitchedOption, on: boolean) => void;
    onchoose?: <N extends ChosenOption>(name: N, value: Choices[N]) => void;
  } = $props();

  const names: SwitchedOption[] = ["upDownToEdges"];
  /** Each option with a choice of values, its default first. */
  const choices: { [N in ChosenOption]: Choices[N][] } = {
    arrowMovementStyle: ["layout", "reading-order"],
    backspaceAndDelete: ["move", "delete"],
  };
  const chosenNames = Object.keys(choices) as ChosenOption[];
  const shown = $derived(
    onchange ? names : names.filter((name) => options[name] !== undefined),
  );
  const shownChoices = $derived(
    onchoose
      ? chosenNames
      : chosenNames.filter((name) => options[name] !== undefined),
  );
</script>

{#if shown.length > 0 || shownChoices.length > 0}
  <div class="options">
    <span class="options-title">Editing options</span>
    {#each shown as name (name)}
      {@const value = options[name]}
      {#if onchange}
        <label class={["option", { on: value }]}>
          <input
            type="checkbox"
            checked={value ?? false}
            onchange={(event) => onchange(name, event.currentTarget.checked)}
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
    {#each shownChoices as name (name)}
      {@const values = choices[name]}
      {@const value = options[name] ?? values[0]}
      {#if onchoose}
        <label class={["option", { on: value !== values[0] }]}>
          <code>{name}</code>
          <select
            {value}
            onchange={(event) =>
              onchoose(name, event.currentTarget.value as Choices[typeof name])}
          >
            {#each values as option (option)}
              <option value={option}>{option}</option>
            {/each}
          </select>
        </label>
      {:else}
        <span class={["option", { on: value !== values[0] }]}>
          <code>{name}</code>
          {value}
        </span>
      {/if}
    {/each}
  </div>
{/if}
