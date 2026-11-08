<script lang="ts">
  // One row of the expression list: a math input, its color, and a message
  // saying what the row means (or why it can't be graphed).
  import type { StructsParseResult } from "@math-libraries/type";
  import type { Context } from "@math-libraries/structs";
  import { MathInput } from "@math-libraries/type-svelte";
  import type { Input } from "@math-libraries/type/dom";
  import type { Strand } from "@math-libraries/type";
  import { untrack } from "svelte";

  interface Props {
    initial: Strand;
    color: string;
    message: string | undefined;
    context: Context;
    onparse: (parsed: StructsParseResult | undefined) => void;
    onremove: () => void;
  }

  let { initial, color, message, context, onparse, onremove }: Props = $props();

  let input: Input | undefined = $state.raw();
  let value: Strand = $state.raw(initial);

  // Parse again whenever the input or what symbols mean changes.
  $effect(() => {
    if (!input) return;
    input.structsContext = context;
    const parsed = input.parsed;
    untrack(() => onparse(parsed));
  });
</script>

<li class="row">
  <span class="swatch" style:background={color}></span>
  <div class="body">
    <MathInput
      bind:input
      bind:value
      element="div"
      class="math"
      aria-label="Expression"
      onchange={() => onparse(input?.parsed)}
    />
    {#if message}<p class="message">{message}</p>{/if}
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
