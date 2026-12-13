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
  import { tick } from "svelte";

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
  const rowViews: Record<number, ExpressionRow> = {};

  /** Moves focus to a row once it's on the page. */
  const focusRow = async (id: number, at?: "start" | "end") => {
    await tick();
    rowViews[id]?.focus(at);
  };

  /** Adds an empty row at `at`, or at the end, and moves focus to it. */
  const addRow = (at = rows.length) => {
    const added = row();
    rows = [...rows.slice(0, at), added, ...rows.slice(at)];
    focusRow(added.id);
  };

  /**
   * Removes a row emptied with Backspace, moving focus to the end of the row
   * above it, or to the start of the row below if it was the first. The last
   * row left stays. Returns whether the row was removed.
   */
  const removeEmptied = (r: Row): boolean => {
    if (rows.length === 1) return false;
    const at = rows.indexOf(r);
    const next = rows[at - 1] ?? rows[at + 1]!;
    rows = rows.filter((other) => other !== r);
    focusRow(next.id, at > 0 ? "end" : "start");
    return true;
  };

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
          bind:this={rowViews[r.id]}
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
          onenter={() => addRow(rows.indexOf(r) + 1)}
          onbackspaceempty={() => removeEmptied(r)}
          onleave={(direction) => {
            // Up goes to the end of the row above, Down to the start of the
            // row below.
            const at = rows.indexOf(r) + (direction === "up" ? -1 : 1);
            const next = rows[at];
            if (next) focusRow(next.id, direction === "up" ? "end" : "start");
          }}
        />
      {/each}
    </ol>
    <button class="add" onclick={() => addRow()}> + Add expression </button>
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
    background: #fafafa;
  }
  .option {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid #e3e3e3;
    background: #fff;
    font-size: 0.85rem;
  }
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* The next row to add, the width of the list, as a row would be. */
  .add {
    display: block;
    width: 100%;
    padding: 0.85rem 0.75rem 0.85rem 3rem;
    border: none;
    border-bottom: 1px solid #e3e3e3;
    background: none;
    font: inherit;
    font-size: 0.9rem;
    text-align: start;
    color: #777;
    cursor: pointer;
  }
  .add:hover {
    background: #f6f6f6;
    color: #333;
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
