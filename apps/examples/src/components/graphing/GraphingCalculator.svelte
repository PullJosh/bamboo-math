<script lang="ts">
  // A graphing calculator: a list of expressions beside a graph.
  import {
    defaults,
    matrixResizing,
    scrubbableDecimals,
  } from "@math-libraries/input";
  import {
    type Strand,
    type StructsParseResult,
  } from "@math-libraries/strands";
  import ExpressionRow from "./ExpressionRow.svelte";
  import Graph from "./Graph.svelte";
  import { context, meaningOf, scopeOf } from "./interpret";
  import { chars } from "./strands";

  const colors = [
    "#c74440",
    "#2d70b3",
    "#388c46",
    "#6042a6",
    "#fa7e19",
    "#000000",
  ];

  interface Row {
    readonly id: number;
    readonly color: string;
    readonly initial: Strand;
  }

  let nextId = 0;
  const row = (initial: Strand = []): Row => {
    const id = nextId++;
    return { id, color: colors[id % colors.length]!, initial };
  };

  let rows: Row[] = $state.raw([row()]);

  // Every matrix in a row has a handle in its corner to drag to resize it.
  // With scrubbable decimals on, every number in a row can be dragged left and
  // right to change it. Each list is made once, so switching between them
  // keeps every row's contents and undo history.
  let dragging = $state(false);
  const withoutDragging = [defaults(), matrixResizing()];
  const withDragging = [defaults(), matrixResizing(), scrubbableDecimals()];
  const plugins = $derived(dragging ? withDragging : withoutDragging);
  let parsed: Record<number, StructsParseResult | undefined> = $state.raw({});

  const definitions = $derived(scopeOf(rows.map((r) => parsed[r.id]?.result)));
  const meanings = $derived(
    rows.map((r) =>
      meaningOf(parsed[r.id], definitions.scope, definitions.repeated),
    ),
  );
  const points = $derived(
    rows.flatMap((r, i) => {
      const found = meanings[i]?.points ?? [];
      return found.map((point) => ({ point, color: r.color }));
    }),
  );
  const regions = $derived(
    rows.flatMap((r, i) => {
      const region = meanings[i]?.region;
      return region ? [{ region, color: r.color }] : [];
    }),
  );
  const curves = $derived(
    rows.flatMap((r, i) => {
      const found = meanings[i]?.curves ?? [];
      return found.map((curve) => ({ curve, color: r.color, row: r.id }));
    }),
  );
</script>

<div class="calculator">
  <aside class="list">
    <label class="option">
      <input type="checkbox" bind:checked={dragging} />
      Drag numbers to change them
    </label>
    <ol>
      {#each rows as r, i (r.id)}
        <ExpressionRow
          initial={r.initial}
          color={r.color}
          message={meanings[i]?.message}
          slider={meanings[i]?.slider}
          missing={meanings[i]?.missing}
          {context}
          {plugins}
          onparse={(result) => (parsed = { ...parsed, [r.id]: result })}
          onremove={() => (rows = rows.filter((other) => other !== r))}
          onaddslider={(name) => {
            // The new definition goes just above the row that needs it.
            const at = rows.indexOf(r);
            const added = row(chars(`${name}=1`));
            rows = [...rows.slice(0, at), added, ...rows.slice(at)];
          }}
        />
      {/each}
    </ol>
    <button class="add" onclick={() => (rows = [...rows, row()])}>
      + Add expression
    </button>
  </aside>
  <main class="graph">
    <Graph {regions} {curves} {points} scope={definitions.scope} />
  </main>
</div>

<style>
  .calculator {
    display: flex;
    height: 100%;
  }
  .list {
    flex: none;
    width: 22rem;
    max-width: 45%;
    overflow-y: auto;
    border-right: 1px solid #ccc;
    background: #fff;
  }
  .option {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid #e3e3e3;
    font-size: 0.85rem;
  }
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .add {
    margin: 0.75rem;
    padding: 0.4rem 0.75rem;
    border: 1px solid #ccc;
    border-radius: 0.375rem;
    background: #fafafa;
    cursor: pointer;
  }
  .add:hover {
    background: #f0f0f0;
  }
  .graph {
    flex: 1;
    min-width: 0;
  }
  @media (max-width: 640px) {
    .calculator {
      flex-direction: column;
    }
    .list {
      width: auto;
      max-width: none;
      max-height: 40%;
      border-right: none;
      border-bottom: 1px solid #ccc;
    }
  }
</style>
