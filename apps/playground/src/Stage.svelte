<script lang="ts">
  import {
    rangeOf,
    type InputOptions,
    type Selection,
    type Strand,
  } from "@math-libraries/input";
  import { beadTypes } from "@math-libraries/input/fixtures";
  import { formatRange, formatSelection, renderInput } from "./render.js";
  import { saved } from "./store.svelte.js";

  // The contents with the selection drawn in place, and a readout of both.

  let {
    root,
    selection,
    options,
  }: {
    root: Strand;
    selection: Selection;
    options: InputOptions | undefined;
  } = $props();

  const range = $derived(rangeOf(root, selection, { beadTypes, options }));
  const overlays = $derived(
    Object.entries(saved.debug)
      .filter(([, on]) => on)
      .map(([flag]) => `show-${flag}`),
  );
</script>

<div
  class={["stage", overlays]}
  {@attach (node) =>
    node.replaceChildren(renderInput(root, selection, range, beadTypes))}
></div>
{#if saved.debug.readout}
  <div class="readout">
    {formatSelection(selection)}, {formatRange(range)}
  </div>
{/if}
