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
    /** Enter, when the input has no use for it: start a new row. */
    onenter: () => void;
    /**
     * Backspace in an empty row. Returns whether it removed the row; if not,
     * the input gets the key.
     */
    onbackspaceempty: () => boolean;
    /** Up or Down, when the caret can't move that way within the row. */
    onleave: (direction: "up" | "down") => void;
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
    onenter,
    onbackspaceempty,
    onleave,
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

  /** Moves focus to the row's input, with the caret at its start or end. */
  export const focus = (at: "start" | "end" = "end") => {
    if (!input) return;
    const root = input.value;
    input.act((tx) =>
      tx.select({ path: [], gap: at === "end" ? root.length : 0 }),
    );
    input.focus();
  };

  const modified = (event: KeyboardEvent) =>
    event.isComposing || event.ctrlKey || event.metaKey || event.altKey;
  const vertical = (event: KeyboardEvent) =>
    event.key === "ArrowUp" || event.key === "ArrowDown";

  // The row reacts to keys the input has no use for. The input calls
  // preventDefault on every key it handles, such as Enter adding a row to a
  // matrix, but it also takes some keys only to announce that they do
  // nothing, so those are checked around it, before and after:
  //
  // - Backspace in an empty row deletes the row, before the input announces
  //   that there's nothing to delete.
  // - Up and Down where the caret can't move, with no column to move in,
  //   go to the row above or below. The selection from before the key is
  //   kept, to see whether the input moved it.
  let before: string | undefined;

  const onkeydowncapture = (event: KeyboardEvent) => {
    before = undefined;
    if (modified(event)) return;
    if (vertical(event) && !event.shiftKey) {
      before = JSON.stringify(input?.state.selection);
    } else if (event.key === "Backspace" && input?.value.length === 0) {
      if (!onbackspaceempty()) return;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const onkeydown = (event: KeyboardEvent) => {
    if (vertical(event) && before !== undefined) {
      if (before === JSON.stringify(input?.state.selection)) {
        onleave(event.key === "ArrowUp" ? "up" : "down");
      }
    } else if (
      event.key === "Enter" &&
      !event.defaultPrevented &&
      !modified(event)
    ) {
      event.preventDefault();
      onenter();
    }
  };
</script>

<li class="row">
  <div class="gutter">
    <span class="swatch" style:background={color}></span>
  </div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="body" {onkeydown} {onkeydowncapture}>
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
  /*
   * A row is a gutter with the row's color, then the input, which fills the
   * rest of the row: the row is the field, so there's no box around the
   * input, and a click anywhere in the row's space lands in it.
   */
  .row {
    position: relative;
    display: flex;
    align-items: stretch;
    border-bottom: 1px solid #e3e3e3;
    background: #fff;
  }
  .gutter {
    flex: none;
    display: flex;
    justify-content: center;
    width: 2.25rem;
    padding-top: 1rem;
    border-right: 1px solid #e3e3e3;
    background: #f6f6f6;
    transition: background 0.1s;
  }
  .row:focus-within .gutter {
    background: #2d70b3;
    border-right-color: #2d70b3;
  }
  .swatch {
    width: 0.8rem;
    height: 0.8rem;
    border-radius: 50%;
    box-shadow: 0 0 0 2px #fff;
  }
  .body {
    flex: 1;
    min-width: 0;
  }
  .body :global(.math) {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    width: 100%;
    min-height: 3rem;
    padding: 0.6rem 2.25rem 0.6rem 0.75rem;
    border: none;
    border-radius: 0;
    outline: none;
    background: transparent;
    font-size: 1.25rem;
  }
  .message,
  .slider,
  .add-slider {
    margin-inline: 0.75rem 2.25rem;
  }
  .message {
    margin-top: -0.25rem;
    margin-bottom: 0.6rem;
    font-size: 0.8rem;
    color: #666;
  }
  .slider {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-top: -0.25rem;
    margin-bottom: 0.6rem;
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
    display: block;
    margin-top: -0.25rem;
    margin-bottom: 0.6rem;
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
  /* Over the input's right padding, shown while the row is in use. */
  .remove {
    position: absolute;
    top: 0.5rem;
    right: 0.35rem;
    width: 1.75rem;
    height: 1.75rem;
    border: none;
    border-radius: 0.25rem;
    background: none;
    font-size: 1.2rem;
    color: #999;
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.1s;
  }
  .row:hover .remove,
  .row:focus-within .remove {
    opacity: 1;
  }
  .remove:hover {
    color: #333;
    background: #f0f0f0;
  }
  @media (hover: none) {
    .remove {
      opacity: 1;
    }
  }
</style>
