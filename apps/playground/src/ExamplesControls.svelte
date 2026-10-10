<script lang="ts">
  // Everything on the input's Examples tab but the input itself: the example
  // list, the framework picker and the editing options. The input is another
  // island, of the chosen framework; the two share nanostores.
  import { examples } from "@math-libraries/input/fixtures";
  import EditingOptions from "./EditingOptions.svelte";
  import {
    chooseExample,
    editingOptions,
    exampleIndex,
    startOver,
  } from "./examples-store.js";
  import { frameworkHref, frameworks } from "./frameworks.js";

  let { framework }: { framework: string } = $props();

  const example = $derived(examples[$exampleIndex] ?? examples[0]!);
</script>

<aside class="sidebar">
  <div class="group">Examples</div>
  {#each examples as { name }, index (index)}
    <button
      type="button"
      class={["item", { current: index === $exampleIndex }]}
      onclick={() => chooseExample(index)}
    >
      {name}
    </button>
  {/each}
</aside>

<header class="examples-head">
  <div class="title-row">
    <h2>{example.name}</h2>
    <nav class="framework-picker" aria-label="Framework">
      {#each frameworks as { id, label } (id)}
        <a
          href={frameworkHref(id)}
          aria-current={id === framework ? "page" : undefined}
        >
          {label}
        </a>
      {/each}
    </nav>
  </div>
  <p class="intro">
    Click the input or Tab to it, then type to add characters. Arrow keys, Home
    and End move the caret, and Tab moves between slots and then out. Hold Shift
    to select, or press Mod+A to select everything. Copy, cut and paste work as
    usual. Backspace and Delete follow the editing option below.
  </p>
  <div class="controls">
    <button type="button" onclick={startOver}>↺ Start over</button>
    <EditingOptions
      options={$editingOptions}
      onchange={(name, on) =>
        editingOptions.set({ ...$editingOptions, [name]: on })}
      onmodechange={(mode) =>
        editingOptions.set({ ...$editingOptions, backspaceAndDelete: mode })}
    />
  </div>
</header>
