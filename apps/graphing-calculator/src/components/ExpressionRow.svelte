<script lang="ts">
  // One row of the expression list: a math input, its color, and a message
  // saying what the row means (or why it can't be graphed). A row defining a
  // name as a number has a slider that rewrites the number.
  import type { PluginList, Transaction } from "@bamboo-math/input";
  import { plainText } from "@bamboo-math/plain-text";
  import type { StructsParseResult } from "@bamboo-math/strands";
  import type { Context } from "@bamboo-math/structs";
  import { MathInput } from "@bamboo-math/input-svelte";
  import "@bamboo-math/input/fonts/stix-two.css";
  import type { HeldTransaction, Input } from "@bamboo-math/input/dom";
  import type { Strand } from "@bamboo-math/strands";
  import { untrack } from "svelte";
  import type { Message } from "@bamboo-math/graph";
  import { appearance } from "./appearance.svelte";
  import { choices, shownColor } from "./colors";
  import { chars } from "./strands";

  interface Props {
    initial: Strand;
    color: string;
    message: Message | undefined;
    /** The number a slider under the row shows, if it has one. */
    slider: number | undefined;
    /** A name the row needs, which a button can define with a slider. */
    missing: string | undefined;
    context: Context;
    /** The plugins the row's input is made of. */
    plugins: PluginList;
    onparse: (parsed: StructsParseResult | undefined) => void;
    /** A color picked for the row, written `#rrggbb`. */
    oncolor: (color: string) => void;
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
    oncolor,
    onremove,
    onaddslider,
    onenter,
    onbackspaceempty,
    onleave,
  }: Props = $props();

  const id = $props.id();
  const colors = $derived(choices(appearance.dark));
  const custom = $derived(!colors.some(({ value }) => value === color));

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

  /** What's in the row, written as plain text. */
  export const text = () =>
    input ? plainText().write(input.value).result : "";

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
  <div class="gutter"></div>
  <div class="beside">
    <button
      class="swatch"
      style:--color={shownColor(color, appearance.dark)}
      aria-label="Change color"
      title="Change color"
      popovertarget="{id}-palette"
    ></button>
    <fieldset class="palette" id="{id}-palette" popover="auto">
      <legend>Color</legend>
      {#each colors as { name, value, shown } (value)}
        <label class="choice" style:--color={shown} title={name}>
          <input
            type="radio"
            name="{id}-color"
            aria-label={name}
            {value}
            checked={value === color}
            onchange={() => oncolor(value)}
          />
        </label>
      {/each}
      <label class="choice custom" class:chosen={custom} title="Custom color">
        <input
          type="color"
          aria-label="Custom color"
          value={color}
          oninput={(event) => oncolor(event.currentTarget.value)}
        />
      </label>
    </fieldset>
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
    <div class="under">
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
      {#if message}
        <p class="message">
          {#if message.warning}
            <svg
              class="warning"
              viewBox="0 0 16 16"
              role="img"
              aria-label="Warning"
            >
              <path class="triangle" d="M8 2 14.5 13.5h-13z" />
              <path d="M8 6.25v3.5M8 11.6v.1" />
            </svg>
          {/if}
          <span>{message.text}</span>
        </p>
      {/if}
      {#if missing}
        <button class="add-slider" onclick={() => onaddslider(missing)}
          >Add slider: {missing}</button
        >
      {/if}
    </div>
  </div>
  <div class="beside end">
    <button class="remove" aria-label="Remove expression" onclick={onremove}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="m4 4 8 8M12 4l-8 8" />
      </svg>
    </button>
  </div>
</li>

<style>
  /*
   * A row is a gutter with the row's color, then the input, which fills the
   * rest of the row: the row is the field, so there's no box around the
   * input, and a click anywhere in the row's space lands in it. What's under
   * the input, such as a slider, is in a grid row of its own, so the color and
   * the remove button can line up with the input alone.
   */
  .row {
    display: grid;
    grid-template: auto auto / 2.25rem minmax(0, 1fr);
    border-bottom: 1px solid light-dark(#e3e3e3, #505050);
    background: light-dark(#fff, #2e2e2e);
  }
  .gutter {
    grid-area: 1 / 1 / 3 / 2;
    border-right: 1px solid light-dark(#e3e3e3, #505050);
    background: light-dark(#f6f6f6, #3d3d3d);
    transition: background 0.1s;
  }
  .row:focus-within .gutter {
    background: #2d70b3;
    border-right-color: #2d70b3;
  }
  /* Centered beside the input, but near the top of a tall one. */
  .beside {
    grid-area: 1 / 1;
    align-self: start;
    display: grid;
    place-content: center;
    height: min(100%, 4rem);
    /* Leaves out the gutter's border. */
    margin-right: 1px;
  }
  .beside.end {
    grid-area: 1 / 2;
    justify-self: end;
    margin-right: 0.35rem;
    /* Over the input, which is positioned too, but only the button itself
       takes clicks from it. */
    position: relative;
    z-index: 1;
    pointer-events: none;
  }
  /* A dot in the middle of a larger button. */
  .swatch {
    display: grid;
    place-content: center;
    width: 1.75rem;
    height: 1.75rem;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    cursor: pointer;
  }
  .swatch::before {
    content: "";
    width: 0.8rem;
    height: 0.8rem;
    border-radius: 50%;
    background: var(--color);
    box-shadow: 0 0 0 2px light-dark(#fff, #2e2e2e);
    transition: scale 0.1s;
  }
  .swatch:hover::before {
    scale: 1.2;
  }
  .swatch:active::before {
    scale: 1.05;
  }
  .swatch:focus-visible {
    outline: 2px solid light-dark(#2d70b3, #5a9fe0);
    outline-offset: -2px;
  }
  .row:focus-within .swatch:focus-visible {
    outline-color: #fff;
  }
  .palette {
    gap: 0.25rem;
    padding: 0.4rem;
    border: 1px solid light-dark(#ccc, #757575);
    border-radius: 0.5rem;
    background: light-dark(#fff, #2e2e2e);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  }
  .palette:popover-open {
    display: flex;
  }
  /* Beside the dot. Without anchors it's in the middle of the page. */
  @supports (position-area: inline-end) {
    .palette {
      inset: auto;
      margin: 0 0.25rem;
      position-area: inline-end;
      position-try-fallbacks: flip-inline;
    }
  }
  .palette legend,
  .choice input {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .choice {
    position: relative;
    display: grid;
    place-content: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    cursor: pointer;
  }
  .choice::before {
    content: "";
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 50%;
    background: var(--color);
  }
  .choice.custom::before {
    background: conic-gradient(
      in hsl longer hue,
      hsl(0 75% 55%),
      hsl(0 75% 55%)
    );
  }
  .choice:hover {
    background: light-dark(#e6e6e6, #525252);
  }
  .choice:active {
    background: light-dark(#d4d4d4, #5e5e5e);
  }
  .choice:has(:checked),
  .choice.chosen {
    box-shadow: inset 0 0 0 2px light-dark(#555, #d4d4d4);
  }
  .choice:has(:focus-visible) {
    outline: 2px solid light-dark(#2d70b3, #5a9fe0);
    outline-offset: 1px;
  }
  .body {
    display: contents;
  }
  .under {
    grid-area: 2 / 2;
  }
  .body :global(.math) {
    grid-area: 1 / 2;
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
    display: flex;
    gap: 0.35rem;
    margin-top: -0.25rem;
    margin-bottom: 0.6rem;
    font-size: 0.8rem;
    color: light-dark(#666, #c8c8c8);
  }
  /* Beside the first line of a message that wraps. */
  .warning {
    flex: none;
    width: 1rem;
    height: 1lh;
    fill: none;
    stroke: #fff;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .warning .triangle {
    fill: light-dark(#b45309, #d9730d);
    stroke: light-dark(#b45309, #d9730d);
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
    accent-color: light-dark(#555, #d4d4d4);
  }
  .bound {
    font-size: 0.75rem;
    color: light-dark(#888, #b4b4b4);
    font-variant-numeric: tabular-nums;
  }
  .add-slider {
    display: block;
    margin-top: -0.25rem;
    margin-bottom: 0.6rem;
    padding: 0.15rem 0.5rem;
    border: 1px solid light-dark(#ccc, #757575);
    border-radius: 0.25rem;
    background: light-dark(#fafafa, #232323);
    font-size: 0.75rem;
    cursor: pointer;
  }
  .add-slider:hover {
    background: light-dark(#f0f0f0, #424242);
  }
  .add-slider:active {
    background: light-dark(#e2e2e2, #525252);
  }
  /* Over the input's right padding, shown while the row is in use. */
  .remove {
    display: grid;
    pointer-events: auto;
    place-content: center;
    width: 1.75rem;
    height: 1.75rem;
    padding: 0;
    border: none;
    border-radius: 0.25rem;
    background: none;
    color: light-dark(#999, #b4b4b4);
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.1s;
  }
  .remove svg {
    width: 1rem;
    height: 1rem;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
  }
  .row:hover .remove,
  .row:focus-within .remove {
    opacity: 1;
  }
  .remove:hover {
    color: light-dark(#333, #f0f0f0);
    background: light-dark(#f0f0f0, #424242);
  }
  .remove:active {
    background: light-dark(#e2e2e2, #525252);
  }
  @media (hover: none) {
    .remove {
      opacity: 1;
    }
  }
</style>
