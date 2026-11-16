<script lang="ts">
  // Below the Examples tab's input: its contents parsed into structs with the
  // default grammar, as an app would parse them, kept up to date as the
  // contents change.
  import {
    defaultGrammar,
    parseStructs,
    resolveGrammar,
    type PathStep,
    type PositionRange,
    type Strand,
    type StructsParseResult,
  } from "@math-libraries/strands";
  import { toDebugString, type Node } from "@math-libraries/structs";
  import { toLatex } from "./compute/latex.js";
  import { contents } from "./examples-store.js";
  import Json from "./structs/Json.svelte";
  import Latex from "./structs/Latex.svelte";

  const { parselets } = resolveGrammar([defaultGrammar()]);

  const parsed = $derived.by((): StructsParseResult | { error: string } => {
    try {
      // Nanostores hand out values as readonly; parsing never changes them.
      return parseStructs($contents as Strand, parselets, {});
    } catch (error) {
      return { error: String(error) };
    }
  });

  const stepText = (step: PathStep) =>
    "row" in step
      ? `${step.slot} of cell ${step.row},${step.col} of bead ${step.bead}`
      : "item" in step
        ? `${step.slot} of item ${step.item} of bead ${step.bead}`
        : `${step.slot} of bead ${step.bead}`;

  /** Where a range is: its gaps, and the slot it's in if it isn't the root. */
  function where({ start, end }: PositionRange): string {
    const gaps = `gaps ${start.gap}–${end.gap}`;
    if (start.path.length === 0) return gaps;
    return `${gaps} in ${start.path.map(stepText).reverse().join(", in ")}`;
  }
</script>

{#snippet structs(node: Node)}
  <Latex latex={toLatex(node)} />
  <div class="debug" title="toDebugString">
    <span>toDebugString</span>
    <code>{toDebugString(node)}</code>
  </div>
  <Json value={node} open={false} />
{/snippet}

<section class="parsed card" aria-live="polite" aria-label="Parsed contents">
  {#if "error" in parsed}
    <h3>Parsing threw</h3>
    <pre class="parsed-error">{parsed.error}</pre>
  {:else if parsed.result !== undefined}
    <h3>Parsed</h3>
    {@render structs(parsed.result)}
  {:else}
    <h3>Doesn't parse</h3>
    <ul class="parsed-issues">
      {#each parsed.issues as issue, i (i)}
        <li><code>{issue.kind}</code> at {where(issue.range)}</li>
      {/each}
    </ul>
    {#each parsed.fragments as fragment, i (i)}
      <div class="parsed-fragment">
        <span class="tag">Fragment, {where(fragment.range)}</span>
        {@render structs(fragment.result)}
      </div>
    {/each}
  {/if}
</section>
