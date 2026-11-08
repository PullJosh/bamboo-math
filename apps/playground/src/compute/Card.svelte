<script lang="ts">
  import type { Path } from "@math-libraries/compute";
  import type { Node } from "@math-libraries/structs";
  import Code from "../structs/Code.svelte";
  import Json from "../structs/Json.svelte";
  import type { Example } from "./examples.js";
  import Math from "./Math.svelte";
  import { computationOf, run, type Ran } from "./run.js";
  import Trace from "./Trace.svelte";

  let { example }: { example: Example } = $props();

  const input = $derived.by(() => {
    const outcome = run(example.input);
    if (!outcome.ok) throw outcome.error;
    return outcome.value as Node;
  });
  const outcome = $derived(run(example.code, input));

  /** Whether a value is a struct, drawn as math. */
  const isNode = (value: unknown): value is Node =>
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "kind" in value;

  /**
   * A value in one line: numbers as JavaScript writes them (NaN and Infinity
   * included, which JSON can't hold), strings quoted, and anything else by
   * its kind, a list of its kinds, or JSON.
   */
  function shown(value: unknown): string {
    if (value === undefined) return "undefined";
    if (typeof value === "number") return String(value);
    if (typeof value === "string") return JSON.stringify(value);
    if (Array.isArray(value)) {
      return `[${value.map((v) => (typeof v === "object" && v && "kind" in v ? String(v.kind) : shown(v))).join(", ")}]`;
    }
    return JSON.stringify(value);
  }
</script>

<article class="card" data-kind={example.kind}>
  <h3>{example.title}</h3>
  <Code code={example.input} label="Input" />
  <Code code={example.code} label="Code" />

  {#if !outcome.ok}
    {#if example.kind === "error"}
      <Math node={input} />
    {/if}
    <div class="error">
      <strong>{outcome.error.name}</strong>: {outcome.error.message}
    </div>
  {:else if example.kind === "error"}
    <div class="error">Expected this to throw, but it returned a value.</div>
  {:else if example.kind === "value"}
    <div class="transform">
      <Math node={input} />
      <span class="arrow">→</span>
      {#if isNode(outcome.value)}
        <Math node={outcome.value} />
      {:else}
        <code class="value">{shown(outcome.value)}</code>
      {/if}
    </div>
    {#if typeof outcome.value === "object"}
      <Json value={outcome.value} label="Value" />
    {/if}
  {:else if example.kind === "matches"}
    {@const paths = outcome.value as Path[]}
    <Math
      node={input}
      highlights={paths.map((path, k) => ({
        path,
        className: `hl hl-${k % 6}`,
      }))}
    />
    <Json value={paths} label="findMatches" />
  {:else}
    {@const { computation, rules } = computationOf(outcome.value as Ran)}
    <div class="transform">
      <Math node={input} />
      <span class="arrow">→</span>
      <Math node={computation.result} />
    </div>
    {#if computation.steps.length === 0}
      <p class="hint">No steps: nothing to do, so the same node came back.</p>
    {:else}
      <Trace steps={computation.steps} {rules} />
    {/if}
    <Json value={computation} label="Computation" open={false} />
  {/if}

  {#if example.note}
    <p class="note">{example.note}</p>
  {/if}
</article>
