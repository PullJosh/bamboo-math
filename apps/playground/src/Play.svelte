<script lang="ts">
  import { createState, handleKeyPress } from "@math-libraries/input";
  import { examples } from "@math-libraries/input/fixtures";
  import { inputConfig } from "./config.js";
  import EditingOptions from "./EditingOptions.svelte";
  import { isForInput, keyPressOf } from "./keys.js";
  import Stage from "./Stage.svelte";
  import { saved } from "./store.svelte.js";

  const example = $derived(examples[saved.example] ?? examples[0]);
  let input = $state.raw(createState(examples[saved.example]?.root ?? []));

  function startOver(): void {
    input = createState(example.root);
  }

  function onkeydown(event: KeyboardEvent): void {
    if (!isForInput(event)) return;
    const next = handleKeyPress(
      input,
      keyPressOf(event),
      inputConfig(saved.playOptions),
    );
    if (!next) return;
    event.preventDefault();
    input = next;
  }
</script>

<svelte:window {onkeydown} />

<div class="layout">
  <aside class="sidebar">
    <div class="group">Examples</div>
    {#each examples as { name }, index (index)}
      <button
        type="button"
        class={["item", { current: index === saved.example }]}
        onclick={() => {
          saved.example = index;
          startOver();
        }}
      >
        {name}
      </button>
    {/each}
  </aside>

  <main>
    <h2>{example.name}</h2>
    <p class="intro">
      Type to add characters. Arrow keys, Home and End move the caret. Hold
      Shift to select. Backspace and Delete follow the editing option below.
    </p>
    <Stage
      root={input.root}
      selection={input.selection}
      options={saved.playOptions}
    />
    <div class="controls">
      <button type="button" onclick={startOver}>↺ Start over</button>
      <EditingOptions
        options={saved.playOptions}
        onchange={(name, on) => (saved.playOptions[name] = on)}
        onmodechange={(mode) => (saved.playOptions.backspaceAndDelete = mode)}
      />
    </div>
  </main>
</div>
