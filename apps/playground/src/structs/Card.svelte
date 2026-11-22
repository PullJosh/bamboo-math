<script lang="ts">
  import {
    equals,
    freeSymbols,
    identical,
    toDebugString,
    validate,
    visit,
    type Context,
    type Node,
    type OperatorRegistry,
    type PathStep,
  } from "@math-libraries/structs";
  import Code from "./Code.svelte";
  import { run, value } from "./evaluate.js";
  import type { Example } from "./examples.js";
  import Json from "./Json.svelte";
  import Latex from "./Latex.svelte";

  let { example }: { example: Example } = $props();

  const pathText = (path: PathStep[]) =>
    path.length === 0
      ? "(root)"
      : path
          .map((step) => (typeof step === "number" ? `[${step}]` : `.${step}`))
          .join("");

  function nodesOf(root: Node): { path: PathStep[]; node: Node }[] {
    const list: { path: PathStep[]; node: Node }[] = [];
    visit(root, (node, path) => void list.push({ node, path }));
    return list;
  }

  const symbolText = (node: Node) => toDebugString(node);
</script>

<article class="card" data-kind={example.kind}>
  <h3>{example.title}</h3>

  {#if example.kind === "node"}
    {@const node = value<Node>(example.code)}
    {@const context = example.context
      ? value<Context>(example.context)
      : undefined}
    <div class="card-grid">
      <div class="preview">
        <Latex latex={example.latex} />
        <div class="debug" title="toDebugString">
          <span>toDebugString</span>
          <code>{toDebugString(node, context)}</code>
        </div>
      </div>
      <div class="data">
        <Code code={example.code} />
        {#if example.context}
          <Code code={example.context} label="Context" />
        {/if}
        <Json value={node} />
      </div>
    </div>
  {:else if example.kind === "contexts"}
    {@const node = value<Node>(example.code)}
    <div class="card-grid">
      <div class="preview">
        <p class="hint">One tree, read differently in each context below.</p>
      </div>
      <div class="data">
        <Code code={example.code} />
        <Json value={node} />
      </div>
    </div>
    <div class="readings">
      {#each example.readings as reading (reading.label)}
        {@const context = value<Context>(reading.context)}
        <div class="reading">
          <div class="reading-label">{reading.label}</div>
          <Latex latex={reading.latex} />
          <Code code={reading.context} label="Context" />
          <div class="debug">
            <span>toDebugString</span>
            <code>{toDebugString(node, context)}</code>
          </div>
        </div>
      {/each}
    </div>
  {:else if example.kind === "compare"}
    {@const a = value<Node>(example.a.code)}
    {@const b = value<Node>(example.b.code)}
    <div class="compare">
      {#each [example.a, example.b] as side, i (i)}
        <div class="compare-side">
          <Latex latex={side.latex} />
          <Code code={side.code} />
          <Json value={i === 0 ? a : b} />
        </div>
      {/each}
      <div class="verdicts">
        {#each [["equals", equals(a, b)], ["identical", identical(a, b)]] as const as [name, result] (name)}
          <div class="verdict" class:yes={result}>
            <code>{name}(a, b)</code>
            <strong>{result ? "true" : "false"}</strong>
          </div>
        {/each}
      </div>
    </div>
  {:else if example.kind === "paths"}
    {@const node = value<Node>(example.code)}
    <div class="card-grid">
      <div class="preview"><Latex latex={example.latex} /></div>
      <div class="data">
        <Code code={example.code} />
        <table class="paths">
          <thead>
            <tr><th>Path</th><th>Kind</th><th>Node</th></tr>
          </thead>
          <tbody>
            {#each nodesOf(node) as { path, node: child }, i (i)}
              <tr>
                <td style:padding-left="{8 + path.length * 6}px"
                  ><code>{pathText(path)}</code></td
                >
                <td><code>{child.kind}</code></td>
                <td><code>{toDebugString(child)}</code></td>
              </tr>
            {/each}
          </tbody>
        </table>
        <Json value={node} open={false} />
      </div>
    </div>
  {:else if example.kind === "free"}
    {@const node = value<Node>(example.code)}
    {@const free = freeSymbols(node)}
    {@const all = nodesOf(node).filter(({ node: n }) => n.kind === "symbol")}
    <div class="card-grid">
      <div class="preview"><Latex latex={example.latex} /></div>
      <div class="data">
        <Code code={example.code} />
        <div class="symbols">
          <span class="symbols-label">Every symbol, in order:</span>
          {#each all as { path }, i (i)}
            {@const isFree = free.some((s) => equals(s, all[i]!.node))}
            <span class="chip" class:free={isFree} title={pathText(path)}>
              {symbolText(all[i]!.node)}
            </span>
          {/each}
        </div>
        <Json value={free} label="freeSymbols(tree)" />
        <p class="hint">
          Free symbols are highlighted. Hover a symbol for its path. A name can
          be both, when it is used inside and outside a binder.
        </p>
      </div>
    </div>
  {:else if example.kind === "transform"}
    {@const result = value<{ before: Node; after: Node }>(example.code)}
    <div class="transform">
      <Latex latex={example.before} />
      <span class="arrow">→</span>
      <Latex latex={example.after} />
    </div>
    <Code code={example.code} />
    <div class="side-by-side">
      <Json value={result.before} label="before" />
      <Json value={result.after} label="after" />
    </div>
  {:else if example.kind === "value"}
    <Code code={example.code} />
    <Json value={value(example.code)} label="Result" />
  {:else if example.kind === "registry"}
    {@const registry = value<OperatorRegistry>(example.code)}
    <Code code={example.code} />
    <div class="table-wrap">
      <table class="registry">
        <thead>
          <tr>
            <th>id</th><th>arity</th><th>commutative</th><th>associative</th><th
              >debugSymbol</th
            ><th>debugNotation</th><th>debugPrecedence</th>
          </tr>
        </thead>
        <tbody>
          {#each Object.values(registry) as op (op.id)}
            <tr>
              <td><code>{op.id}</code></td>
              <td
                >{op.arity.min}{op.arity.max === op.arity.min
                  ? ""
                  : `–${op.arity.max ?? "∞"}`}</td
              >
              <td>{op.commutative ? "✓" : ""}</td>
              <td>{op.associative ? "✓" : ""}</td>
              <td><code>{op.debugSymbol ?? ""}</code></td>
              <td>{op.debugNotation ?? ""}</td>
              <td>{op.debugPrecedence ?? ""}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else if example.kind === "problems"}
    {@const node = value<Node>(example.code)}
    {#if example.latex}
      <Latex latex={example.latex} />
    {/if}
    <Code code={example.code} />
    <table class="paths">
      <thead>
        <tr><th>Path</th><th>Kind</th><th>Message</th></tr>
      </thead>
      <tbody>
        {#each validate(node) as problem, i (i)}
          <tr>
            <td><code>{pathText([...problem.path])}</code></td>
            <td><code>{problem.kind}</code></td>
            <td>{problem.message}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <Json value={node} open={false} />
  {:else if example.kind === "error"}
    {@const outcome = run(example.code)}
    {#if example.latex}
      <Latex latex={example.latex} />
    {/if}
    <Code code={example.code} />
    <div class="error">
      {#if outcome.ok}
        Expected this to throw, but it returned a value.
      {:else}
        <strong>{outcome.error.name}</strong>: {outcome.error.message}
      {/if}
    </div>
  {:else if example.kind === "missing"}
    <Latex latex={example.latex} />
  {/if}

  {#if example.note}
    <p class="note">{example.note}</p>
  {/if}
</article>
