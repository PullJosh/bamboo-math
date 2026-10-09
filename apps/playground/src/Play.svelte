<script lang="ts">
  import { moveSelection, type Selection } from "@math-libraries/input";
  import { caret, examples } from "@math-libraries/input/fixtures";
  import { beadTypes } from "./bead-types.js";
  import EditingOptions from "./EditingOptions.svelte";
  import { isForPage, isMoveKey } from "./keys.js";
  import Stage from "./Stage.svelte";
  import { saved } from "./store.svelte.js";

  let selection: Selection = $state.raw(caret(0));
  const example = $derived(examples[saved.example] ?? examples[0]);

  function onkeydown(event: KeyboardEvent): void {
    if (!isForPage(event) || !isMoveKey(event.key)) return;
    event.preventDefault();
    selection = moveSelection(
      { root: example.root, selection },
      { key: event.key, shift: event.shiftKey },
      { beadTypes, options: saved.playOptions },
    ).selection;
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
          selection = caret(0);
        }}
      >
        {name}
      </button>
    {/each}
  </aside>

  <main>
    <h2>{example.name}</h2>
    <p class="intro">
      Arrow keys, Home and End move the caret. Hold Shift to select.
    </p>
    <Stage root={example.root} {selection} options={saved.playOptions} />
    <div class="controls">
      <button type="button" onclick={() => (selection = caret(0))}>
        ↺ Start over
      </button>
      <EditingOptions
        options={saved.playOptions}
        onchange={(name, on) => (saved.playOptions[name] = on)}
      />
    </div>
  </main>
</div>
