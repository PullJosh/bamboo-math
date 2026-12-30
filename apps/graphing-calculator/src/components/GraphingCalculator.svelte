<script lang="ts">
  // A graphing calculator: a list of expressions beside a graph.
  import {
    defaults,
    matrixResizing,
    scrubbableDecimals,
  } from "@bamboo-math/input";
  import { type Strand, type StructsParseResult } from "@bamboo-math/strands";
  import ExpressionRow from "./ExpressionRow.svelte";
  import Graph from "./Graph.svelte";
  import ImageEditor, { type ImageRow } from "./ImageEditor.svelte";
  import type { PlaneView } from "../image/window";
  import type { Dimension } from "./scene/camera";
  import {
    graphColors as colors,
    rowContext as context,
    rowMeaning,
    rowScope,
  } from "@bamboo-math/graph";
  import { appearance } from "./appearance.svelte";
  import { shownColor } from "./colors";
  import { chars } from "./strands";
  import "./theme.css";
  import { tick } from "svelte";
  import { MediaQuery } from "svelte/reactivity";

  interface Row {
    readonly id: number;
    readonly color: string;
    readonly initial: Strand;
  }

  let nextId = 0;
  const row = (initial: Strand = []): Row => {
    const id = nextId++;
    return { id, color: colors[id % colors.length]!.value, initial };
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

  /** Whether the list is above the graph, where it's too narrow for beside. */
  const stacked = new MediaQuery("max-width: 640px");
  let width = $state(0);
  let height = $state(0);
  let listHeight = $state(0);
  /** Whether the list is open. Closed, it's hidden, so its rows are kept. */
  let open = $state(true);
  /** The size the list was last dragged to in each layout, in pixels. */
  let dragged: { beside?: number; above?: number } = $state({});

  const clamp = (value: number, [least, most]: readonly [number, number]) =>
    Math.min(Math.max(value, least), most);
  /** The least and most the list can be: its width, or its height when above. */
  const limits = $derived.by((): readonly [number, number] => {
    const [least, room] = stacked.current ? [96, height] : [220, width];
    return [least, Math.max(least, Math.round(room * 0.65))];
  });
  /** The list's size, or undefined to fit its rows, as it does above at first. */
  const size = $derived.by(() => {
    if (stacked.current) {
      return dragged.above && clamp(dragged.above, limits);
    }
    return clamp(dragged.beside ?? Math.min(352, width * 0.45), limits);
  });

  /** Sizes the list, or closes it when that's far too small. */
  function resize(to: number) {
    open = to > limits[0] / 2;
    if (!open) return;
    dragged[stacked.current ? "above" : "beside"] = clamp(to, limits);
  }

  let calculator: HTMLElement | undefined = $state();
  /** Where on the edge it was taken hold of, while it's being dragged. */
  let heldAt: number | undefined = $state();

  /** How far the pointer is into the calculator, the way the list is sized. */
  function pointerAt(event: PointerEvent) {
    const { left, top } = calculator!.getBoundingClientRect();
    return stacked.current ? event.clientY - top : event.clientX - left;
  }
  function edgeDown(event: PointerEvent) {
    if (event.button !== 0) return;
    const edge = event.currentTarget as HTMLElement;
    edge.setPointerCapture(event.pointerId);
    heldAt = pointerAt(event) - (open ? (size ?? listHeight) : 0);
  }
  function edgeMove(event: PointerEvent) {
    if (heldAt !== undefined) resize(pointerAt(event) - heldAt);
  }
  function edgeKey(event: KeyboardEvent) {
    const now = open ? (size ?? listHeight) : 0;
    const [less, more] = stacked.current
      ? ["ArrowUp", "ArrowDown"]
      : ["ArrowLeft", "ArrowRight"];
    if (event.key === "Enter") open = !open;
    else if (event.key === less && open) resize(Math.max(now - 16, limits[0]));
    else if (event.key === more) resize(Math.max(now + 16, limits[0]));
    else if (event.key === "Home") resize(limits[0]);
    else if (event.key === "End") resize(limits[1]);
    else return;
    event.preventDefault();
  }

  /** How many dimensions the graph shows. */
  let dimension: Dimension = $state(2);

  /** A row's color as it's shown on the graph. */
  const colorOf = (r: Row) => shownColor(r.color, appearance.dark);

  const definitions = $derived(rowScope(rows.map((r) => parsed[r.id]?.result)));
  const meanings = $derived(
    rows.map((r) =>
      rowMeaning(
        parsed[r.id],
        definitions.scope,
        definitions.repeated,
        dimension,
      ),
    ),
  );
  const points = $derived(
    rows.flatMap((r, i) => {
      const found = meanings[i]?.points ?? [];
      return found.map((point) => ({ point, color: colorOf(r), row: r.id }));
    }),
  );
  const spacePoints = $derived(
    rows.flatMap((r, i) => {
      const found = meanings[i]?.spacePoints ?? [];
      return found.map((point) => ({ point, color: colorOf(r), row: r.id }));
    }),
  );
  const surfaces = $derived(
    rows.flatMap((r, i) => {
      const found = meanings[i]?.surfaces ?? [];
      return found.map((surface) => ({
        surface,
        color: colorOf(r),
        row: r.id,
      }));
    }),
  );
  const solids = $derived(
    rows.flatMap((r, i) => {
      const solid = meanings[i]?.solid;
      return solid ? [{ solid, color: colorOf(r), row: r.id }] : [];
    }),
  );
  /** The rows with something to draw, but none of it in view. */
  let outOfView: readonly number[] = $state.raw([]);
  const lines = $derived(
    rows.flatMap((r, i) => {
      const set = meanings[i]?.line;
      return set ? [{ set, color: colorOf(r), row: r.id }] : [];
    }),
  );
  const regions = $derived(
    rows.flatMap((r, i) => {
      const region = meanings[i]?.region;
      return region ? [{ region, color: colorOf(r), row: r.id }] : [];
    }),
  );
  const curves = $derived(
    rows.flatMap((r, i) => {
      const found = meanings[i]?.curves ?? [];
      return found.map((curve) => ({ curve, color: colorOf(r), row: r.id }));
    }),
  );

  /** What an image is being made of, while the image editor is open. */
  let imaging:
    | {
        rows: ImageRow[];
        unfinished: number[];
        view: PlaneView;
        dimension: 1 | 2;
      }
    | undefined = $state.raw();

  function makeImage(view: PlaneView) {
    if (dimension === 3) return;
    const found: ImageRow[] = [];
    const unfinished: number[] = [];
    for (const [i, r] of rows.entries()) {
      const parse = parsed[r.id];
      const text = rowViews[r.id]?.text() ?? "";
      const number = i + 1;
      if (parse?.result) {
        found.push({ number, node: parse.result, text, color: r.color });
      } else if (text.trim()) unfinished.push(number);
    }
    imaging = { rows: found, unfinished, view, dimension };
  }
</script>

<div
  class="calculator"
  bind:this={calculator}
  bind:clientWidth={width}
  bind:clientHeight={height}
>
  <aside
    class="list"
    id="expressions"
    aria-label="Expressions"
    hidden={!open}
    bind:offsetHeight={listHeight}
    style:width={stacked.current ? undefined : `${size}px`}
    style:height={stacked.current && size ? `${size}px` : undefined}
    style:max-height={stacked.current && size ? "none" : undefined}
  >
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
          message={meanings[i]?.message ??
            (outOfView.includes(r.id)
              ? { text: "None of this is in view." }
              : undefined)}
          slider={meanings[i]?.slider}
          missing={meanings[i]?.missing}
          {context}
          {plugins}
          onparse={(result) => (parsed = { ...parsed, [r.id]: result })}
          oncolor={(color) =>
            (rows = rows.map((other) =>
              other === r ? { ...r, color } : other,
            ))}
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
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a separator that moves is a control) -->
  <div
    class="edge"
    class:held={heldAt !== undefined}
    role="separator"
    tabindex="0"
    aria-label="Resize expressions"
    aria-controls="expressions"
    aria-orientation={stacked.current ? "horizontal" : "vertical"}
    aria-valuemin={0}
    aria-valuemax={limits[1]}
    aria-valuenow={open ? Math.round(size ?? listHeight) : 0}
    onpointerdown={edgeDown}
    onpointermove={edgeMove}
    onlostpointercapture={() => (heldAt = undefined)}
    ondblclick={() => {
      dragged = {};
      open = true;
    }}
    onkeydown={edgeKey}
  ></div>
  <main class="graph">
    <Graph
      bind:dimension
      bind:outOfView
      {regions}
      {curves}
      {points}
      {lines}
      {surfaces}
      {solids}
      {spacePoints}
      scope={definitions.scope}
      onimage={makeImage}
    />
    <button
      class="toggle"
      aria-label={open ? "Hide expressions" : "Show expressions"}
      title={open ? "Hide expressions" : "Show expressions"}
      aria-expanded={open}
      aria-controls="expressions"
      onclick={() => (open = !open)}
    >
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
        <path d="M6 2.5v11" />
        {#if open}<path class="filled" d="M2 3h4v10H2z" />{/if}
      </svg>
    </button>
  </main>
</div>
{#if imaging}
  <ImageEditor {...imaging} onclose={() => (imaging = undefined)} />
{/if}

<style>
  .calculator {
    display: flex;
    height: 100%;
  }
  .list {
    flex: none;
    box-sizing: border-box;
    overflow-y: auto;
    background: light-dark(#fafafa, #232323);
  }
  .list[hidden] {
    display: none;
  }
  /* The line between the list and the graph, which is easier to take hold of
     than it is wide. */
  .edge {
    position: relative;
    z-index: 1;
    flex: none;
    width: 1px;
    background: light-dark(#ccc, #757575);
    cursor: col-resize;
    touch-action: none;
    user-select: none;
  }
  .edge::before {
    content: "";
    position: absolute;
    inset: 0 -6px 0 -3px;
  }
  .edge::after {
    content: "";
    position: absolute;
    inset: 0 -1px;
    background: light-dark(#2d70b3, #5a9fe0);
    opacity: 0;
    transition: opacity 0.15s;
  }
  .edge:hover::after,
  .edge.held::after,
  .edge:focus-visible::after {
    opacity: 1;
  }
  .edge:focus {
    outline: none;
  }
  .toggle {
    position: absolute;
    top: 0.75rem;
    left: 0.75rem;
    display: grid;
    place-content: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: 1px solid light-dark(#ccc, #757575);
    border-radius: 0.5rem;
    background: light-dark(#fff, #2e2e2e);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
    cursor: pointer;
  }
  .toggle:hover {
    background: light-dark(#f1f1f1, #424242);
  }
  .toggle:active {
    background: light-dark(#e2e2e2, #525252);
  }
  .toggle svg {
    fill: none;
    stroke: light-dark(#444, #e4e4e4);
    stroke-width: 1.25;
  }
  .toggle .filled {
    fill: light-dark(#bbb, #a6a6a6);
    stroke: none;
  }
  .option {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid light-dark(#e3e3e3, #505050);
    background: light-dark(#fff, #2e2e2e);
    font-size: 0.85rem;
    cursor: pointer;
  }
  .option:hover {
    background: light-dark(#f6f6f6, #3d3d3d);
  }
  .option:active {
    background: light-dark(#ececec, #525252);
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
    border-bottom: 1px solid light-dark(#e3e3e3, #505050);
    background: none;
    font: inherit;
    font-size: 0.9rem;
    text-align: start;
    color: light-dark(#777, #c4c4c4);
    cursor: pointer;
  }
  .add:hover {
    background: light-dark(#f1f1f1, #424242);
    color: light-dark(#333, #f0f0f0);
  }
  .add:active {
    background: light-dark(#e6e6e6, #525252);
  }
  .graph {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
  }
  @media (max-width: 640px) {
    .calculator {
      flex-direction: column;
    }
    .list {
      max-height: 40%;
    }
    .edge {
      width: auto;
      height: 1px;
      cursor: row-resize;
    }
    .edge::before {
      inset: -3px 0 -8px;
    }
    .edge::after {
      inset: -1px 0;
    }
    .toggle svg {
      rotate: 90deg;
    }
  }
</style>
