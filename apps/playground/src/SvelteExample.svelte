<script lang="ts">
  // The Examples tab's input, mounted with the Svelte adapter, as a Svelte
  // app would. It reads and writes the contents the other islands share.
  import "@math-libraries/input/dom/base.css";
  import "@math-libraries/input/dom/renderers.css";
  import type { Strand } from "@math-libraries/input";
  import { MathInput } from "@math-libraries/input-svelte";
  import { inputConfig } from "./config.js";
  import { contents, editingOptions, startOver } from "./examples-store.js";
  import "./renderers.css";
  import { readers, runReaders } from "./readers.js";
  import { renderers } from "./renderers.js";

  const config = inputConfig();
  // Nanostores hand out values as readonly; the input never changes them.
  const value = $derived($contents as Strand);
</script>

<svelte:boundary
  onerror={(error, reset) => {
    // Saved contents the input can't hold, say from an older playground.
    console.error(error);
    startOver();
    reset();
  }}
>
  <MathInput
    {value}
    onchange={(state) => contents.set(state.root)}
    {config}
    preferences={$editingOptions}
    onpreferencechange={(name, value) => {
      if (name in $editingOptions) {
        editingOptions.set({ ...$editingOptions, [name]: value });
      }
    }}
    {renderers}
    {readers}
    {runReaders}
    element="div"
    class="example-input"
    aria-label="Example"
  />
</svelte:boundary>
