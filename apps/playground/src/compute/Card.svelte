<script lang="ts">
  import type { Node } from "@math-libraries/structs";
  import Code from "../structs/Code.svelte";
  import Json from "../structs/Json.svelte";
  import type { Example } from "./examples.js";
  import Math from "./Math.svelte";
  import { run } from "./run.js";

  let { example }: { example: Example } = $props();

  const input = $derived.by(() => {
    const outcome = run(example.input);
    if (!outcome.ok) throw outcome.error;
    return outcome.value as Node;
  });
  const outcome = $derived(run(example.code, input));

  const nodeKinds: ReadonlySet<string> = new Set([
    "rational",
    "approximate",
    "symbol",
    "constant",
    "apply",
    "relation",
    "system",
    "finiteSet",
    "interval",
    "setBuilder",
    "call",
    "lambda",
    "derivative",
    "functionDerivative",
    "limit",
    "vector",
    "matrix",
    "tuple",
  ] satisfies Node["kind"][]);

  /**
   * Whether a value is a struct, drawn as math. Other values have a `kind`
   * too, such as a `SolveProblem`, so the kind must be a node's.
   */
  const isNode = (value: unknown): value is Node =>
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    nodeKinds.has(String((value as { kind?: unknown }).kind));

  /** Whether a value is a nonempty list of structs, drawn as math. */
  const isNodeList = (value: unknown): value is Node[] =>
    Array.isArray(value) && value.length > 0 && value.every(isNode);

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
  {:else}
    <div class="transform">
      <Math node={input} />
      <span class="arrow">→</span>
      {#if isNode(outcome.value)}
        <Math node={outcome.value} />
      {:else if isNodeList(outcome.value)}
        {#each outcome.value as node, i (i)}
          {#if i > 0}<span class="comma">,</span>{/if}
          <Math {node} />
        {/each}
      {:else}
        <code class="value">{shown(outcome.value)}</code>
      {/if}
    </div>
    {#if outcome.value === input}
      <p class="hint">The same node came back: there was nothing to do.</p>
    {/if}
    {#if typeof outcome.value === "object"}
      <Json
        value={outcome.value}
        label="Value"
        open={!isNode(outcome.value) && !isNodeList(outcome.value)}
      />
    {/if}
  {/if}

  {#if example.note}
    <p class="note">{example.note}</p>
  {/if}
</article>
