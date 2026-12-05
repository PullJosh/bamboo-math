<script lang="ts">
  // One row of the expression list: a math input, its color, and a message
  // saying what the row means (or why it can't be graphed). A row defining a
  // name as a number has a slider that rewrites the number.
  import type { PluginList, Transaction } from "@math-libraries/input";
  import type { StructsParseResult } from "@math-libraries/strands";
  import type { Context } from "@math-libraries/structs";
  import { MathInput } from "@math-libraries/input-svelte";
  import "@math-libraries/input/fonts/stix-two.css";
  import type { HeldTransaction, Input } from "@math-libraries/input/dom";
  import type { Strand } from "@math-libraries/strands";
  import { untrack } from "svelte";
  import { chars } from "./strands";

  interface Props {
    initial: Strand;
    color: string;
    message: string | undefined;
    /** The number a slider under the row shows, if it has one. */
    slider: number | undefined;
    /** A name the row needs, which a button can define with a slider. */
    missing: string | undefined;
    context: Context;
    /** The plugins the row's input is made of. */
    plugins: PluginList;
    onparse: (parsed: StructsParseResult | undefined) => void;
    onremove: () => void;
    onaddslider: (name: string) => void;
  }

  let {
    initial,
    color,
    message,
    slider,
    missing,
    context,
    plugins,
    onparse,
    onremove,
    onaddslider,
  }: Props = $props();

  let input: Input | undefined = $state.raw();
  let value: Strand = $state.raw(initial);

  // Parse again whenever the input or what symbols mean changes.
  $effect(() => {
    if (!input) return;
    input.structsContext = context;
    const parsed = input.parsed;
    untrack(() => onparse(parsed));
  });

  // The slider runs from −10 to 10, widened to take in a number typed
  // outside that.
  const min = $derived(Math.min(-10, Math.floor(slider ?? 0)));
  const max = $derived(Math.max(10, Math.ceil(slider ?? 0)));

  /** A slider's number as typed, to a tenth, with a minus sign. */
  const written = (value: number): string =>
    String(Math.round(value * 10) / 10 || 0).replace("-", "−");

  /**
   * Writes `value` in place of the number the row defines its name as, the
   * right side of its `=`, where it was parsed from. The caret stays where
   * it was.
   */
  const write = (tx: Transaction, value: number) => {
    tx.replaceNode(["operands", 1], chars(written(value)));
  };

  // While the slider's thumb is held, the numbers it writes are one held
  // transaction: one undo step, announced once, when the thumb is let go.
  // Moved from the keyboard, each number is an edit of its own.
  let held: HeldTransaction | undefined;
  const setValue = (value: number) => {
    if (held?.active) held.update((tx) => write(tx, value));
    else input?.act((tx) => write(tx, value));
  };
  const endDrag = () => {
    held?.commit();
    held = undefined;
  };
</script>

<li class="row">
  <span class="swatch" style:background={color}></span>
  <div class="body">
    <MathInput
      bind:input
      bind:value
      {plugins}
      element="div"
      class="math"
      font="stix-two"
      aria-label="Expression"
      onchange={() => onparse(input?.parsed)}
    />
    {#if slider !== undefined}
      <div class="slider">
        <span class="bound">{written(min)}</span>
        <input
          type="range"
          {min}
          {max}
          step="0.1"
          value={slider}
          aria-label="Value"
          onpointerdown={() => (held = input?.hold())}
          onpointerup={endDrag}
          onpointercancel={endDrag}
          oninput={(event) => setValue(event.currentTarget.valueAsNumber)}
        />
        <span class="bound">{written(max)}</span>
      </div>
    {/if}
    {#if message}<p class="message">{message}</p>{/if}
    {#if missing}
      <button class="add-slider" onclick={() => onaddslider(missing)}
        >Add slider: {missing}</button
      >
    {/if}
  </div>
  <button class="remove" aria-label="Remove expression" onclick={onremove}
    >×</button
  >
</li>

<style>
  .row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.75rem 0.5rem;
    border-bottom: 1px solid #e3e3e3;
  }
  .swatch {
    flex: none;
    width: 0.75rem;
    height: 0.75rem;
    margin-top: 0.45rem;
    border-radius: 50%;
  }
  .body {
    flex: 1;
    min-width: 0;
  }
  .body :global(.math) {
    display: block;
    min-height: 1.6rem;
    font-size: 1.2rem;
  }
  .message {
    margin: 0.25rem 0 0;
    font-size: 0.8rem;
    color: #666;
  }
  .slider {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-top: 0.4rem;
  }
  .slider input {
    flex: 1;
    min-width: 0;
    accent-color: #555;
  }
  .bound {
    font-size: 0.75rem;
    color: #888;
    font-variant-numeric: tabular-nums;
  }
  .add-slider {
    margin-top: 0.35rem;
    padding: 0.15rem 0.5rem;
    border: 1px solid #ccc;
    border-radius: 0.25rem;
    background: #fafafa;
    font-size: 0.75rem;
    cursor: pointer;
  }
  .add-slider:hover {
    background: #f0f0f0;
  }
  .remove {
    flex: none;
    border: none;
    background: none;
    font-size: 1.2rem;
    color: #999;
    cursor: pointer;
  }
  .remove:hover {
    color: #333;
  }
</style>
