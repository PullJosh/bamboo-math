<script lang="ts">
  // What a piece of compute code gave: the input and the value drawn as math
  // where they're structs, and as JSON besides, or the error it threw. The
  // cards and the editor show results the same way.
  import type { Node } from "@math-libraries/structs";
  import Json from "../structs/Json.svelte";
  import Math from "./Math.svelte";
  import { hasNode, isNode, shown, type Shown } from "./values.js";

  let {
    input,
    outcome,
    expectError = false,
  }: {
    /** The node the code started from, if it had one. */
    input?: Node | undefined;
    outcome: Shown;
    /** Whether the code is meant to throw, as an error card's is. */
    expectError?: boolean;
  } = $props();
</script>

{#if !outcome.ok}
  {#if expectError && input}
    <Math node={input} />
  {/if}
  <div class="error">
    <strong>{outcome.error.name}</strong>: {outcome.error.message}
  </div>
{:else if expectError}
  <div class="error">Expected this to throw, but it returned a value.</div>
{:else}
  <div class="transform">
    {#if input}
      <Math node={input} />
      <span class="arrow">→</span>
    {/if}
    {#if isNode(outcome.value)}
      <Math node={outcome.value} />
    {:else if hasNode(outcome.value)}
      <!-- A list with structs in it: each struct as math, the rest as values. -->
      {#each outcome.value as item, i (i)}
        {#if i > 0}<span class="comma">,</span>{/if}
        {#if isNode(item)}
          <Math node={item} />
        {:else}
          <code class="value">{shown(item)}</code>
        {/if}
      {/each}
    {:else if outcome.described}
      <span class="value described">{outcome.described}</span>
    {:else}
      <code class="value">{shown(outcome.value)}</code>
    {/if}
  </div>
  {#if input && (outcome.same ?? outcome.value === input)}
    <p class="hint">The same node came back: there was nothing to do.</p>
  {/if}
  {#if !outcome.described && typeof outcome.value === "object" && outcome.value !== null}
    <Json
      value={outcome.value}
      label="Value"
      open={!isNode(outcome.value) && !hasNode(outcome.value)}
    />
  {/if}
{/if}

<style>
  .described {
    color: var(--muted);
    font-size: 13px;
  }
</style>
