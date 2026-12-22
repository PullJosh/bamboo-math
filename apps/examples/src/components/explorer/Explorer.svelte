<script lang="ts">
  // A math explorer: one input, and everything the packages can say about
  // what's typed in it, worked out in a worker as you type.
  import { parseLatex } from "@bamboo-math/parse-latex";
  import {
    defaultGrammar,
    resolveGrammar,
    serializeLatex,
    type Strand,
    type StructsParseResult,
  } from "@bamboo-math/strands";
  import { MathInput } from "@bamboo-math/input-svelte";
  import "@bamboo-math/input/fonts/stix-two.css";
  import type { Input } from "@bamboo-math/input/dom";
  import { functionsOf, type Node } from "@bamboo-math/structs";
  import { beadTypes } from "../shared/conversions";
  import { onDestroy, tick, untrack } from "svelte";
  import { context, type Phrase, type Section } from "./diagnose";
  import { examples } from "./examples";
  import MathPart from "./MathPart.svelte";
  import Plot from "./Plot.svelte";
  import type { Request, Response } from "./worker";

  let input: Input | undefined = $state.raw();
  // The entry is kept in the page's address as LaTeX, so a reload keeps it
  // and a link opens the same entry.
  const latexNames = {
    functions: functionsOf(context).map(({ name }) => name),
    symbols: resolveGrammar([defaultGrammar()]).names.symbols,
  };

  /** The entry in the address, if there's one that reads as LaTeX. */
  function fromAddress(): Strand | undefined {
    const latex = new URLSearchParams(location.search).get("latex");
    return latex === null ? undefined : parseLatex(latex).result;
  }

  function toAddress(strand: Strand) {
    const url = new URL(location.href);
    if (strand.length === 0) url.searchParams.delete("latex");
    else {
      url.searchParams.set(
        "latex",
        serializeLatex(strand, beadTypes, { names: latexNames }),
      );
    }
    history.replaceState(null, "", url);
  }

  let value: Strand = $state.raw(fromAddress() ?? examples[0]!.strand);
  let parsed: StructsParseResult | undefined = $state.raw();

  /** The sections shown: the latest entry's, then the last entry's still to come. */
  let sections: Section[] = $state.raw([]);
  /** The last entry's sections, kept in view until the latest's arrive. */
  let previous: Section[] = [];
  let arrived: Section[] = [];
  let working = $state(false);
  let ms: number | undefined = $state();

  // The worker runs one entry at a time. Typing while it works queues the
  // latest entry; one that runs long is stopped and the worker started
  // again, so a slow analysis never holds up the next.
  let worker: Worker;
  let current = 0;
  let started = 0;
  let queued: Node | undefined;

  function startWorker() {
    worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<Response>) => {
      if (data.id !== current) return;
      if ("section" in data) {
        arrived = [...arrived, data.section];
        const titles = new Set(arrived.map((s) => s.title));
        sections = [
          ...arrived,
          ...previous.filter((s) => !titles.has(s.title)),
        ];
        return;
      }
      sections = arrived;
      ms = data.ms;
      working = false;
      if (queued) {
        const next = queued;
        queued = undefined;
        send(next);
      }
    };
  }
  startWorker();
  onDestroy(() => worker.terminate());

  function send(node: Node) {
    current++;
    started = performance.now();
    previous = sections;
    arrived = [];
    working = true;
    worker.postMessage({ id: current, node } satisfies Request);
  }

  function analyze(node: Node) {
    if (!working) return send(node);
    if (performance.now() - started < 250) {
      queued = node;
      return;
    }
    worker.terminate();
    startWorker();
    queued = undefined;
    send(node);
  }

  // An entry that doesn't parse reads as unfinished while you type, and as
  // a mistake once you pause on it.
  const pause = 1500;
  let paused = $state(false);
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  onDestroy(() => clearTimeout(pauseTimer));

  function update() {
    if (!input) return;
    input.structsContext = context;
    parsed = input.parsed;
    paused = false;
    clearTimeout(pauseTimer);
    pauseTimer = setTimeout(() => (paused = true), pause);
    toAddress(value);
    const node = parsed?.result;
    if (node) analyze(node);
    else if (!parsed?.issues.length || !parsed.fragments.length) {
      // Nothing to explore: drop whatever the worker still sends.
      current++;
      queued = undefined;
      working = false;
      sections = [];
    }
  }

  // Parse once the input is ready. Only the input is tracked: `update`
  // reads and writes the worker's state, which mustn't run this again.
  $effect(() => {
    if (input) untrack(update);
  });

  const unfinished = $derived(
    parsed !== undefined &&
      !parsed.result &&
      parsed.issues.length > 0 &&
      parsed.fragments.length > 0,
  );
  const empty = $derived(!parsed || (!parsed.result && !unfinished));
  /** Unfinished, and left that way: the kinds of issue that stop it parsing. */
  const stuck = $derived(
    unfinished && paused
      ? [...new Set(parsed!.issues.map((issue) => issue.kind))]
      : undefined,
  );

  // On a wide screen the sections with a plot sit beside the rest, and stay
  // in view as the rest scroll by.
  const figures = $derived(sections.filter((s) => s.plot));
  const details = $derived(sections.filter((s) => !s.plot));
</script>

{#snippet phrase(
  words: Phrase,
)}{#if typeof words === "string"}{words}{:else}{#each words as part, i (i)}{#if typeof part === "string"}{part}{:else}<MathPart
          node={part.math}
        />{/if}{/each}{/if}{/snippet}

{#snippet sectionView(section: Section)}
  <section>
    <h2>{section.title}</h2>
    {#if section.text}<p class="text">{section.text}</p>{/if}
    {#if section.plot}<div class="plot">
        <Plot plot={section.plot} />
      </div>{/if}
    {#if section.rows.length > 0}
      <dl>
        {#each section.rows as row, i (i)}
          <dt>{@render phrase(row.label)}</dt>
          <dd>
            <span class="value">{@render phrase(row.value)}</span>
            {#if row.detail}<span class="detail"
                >{@render phrase(row.detail)}</span
              >{/if}
          </dd>
        {/each}
      </dl>
    {/if}
  </section>
{/snippet}

<div class="explorer">
  <div class="entry">
    <MathInput
      bind:input
      bind:value
      element="div"
      class="math"
      font="stix-two"
      aria-label="Math to explore"
      onchange={update}
    />
  </div>
  <div class="column">
    <div class="examples">
      <span>Try:</span>
      {#each examples as example (example.label)}
        <button
          onclick={async () => {
            // Setting the contents isn't an edit, so it isn't reported.
            value = example.strand;
            await tick();
            update();
            input?.focus();
          }}>{example.label}</button
        >
      {/each}
    </div>

    <!-- An unfinished entry keeps the last entry's sections, dimmed, so the
       page doesn't jump on every keystroke that leaves it unfinished. -->
    <p class="status">
      {#if empty}Type some math above.{:else if stuck}<span class="stuck"
          >This doesn't read as math: {#each stuck as kind, i (kind)}{#if i > 0},
            {/if}<code>{kind}</code>{/each}.</span
        >{:else if unfinished}Keep typing…{:else if working}Working…{:else if ms !== undefined}Worked
        out in {ms < 1 ? "under 1" : Math.round(ms)} ms, in your browser.{/if}
    </p>
    {#if !empty && !stuck}
      <div
        class="sections"
        class:split={figures.length > 0}
        class:stale={working || unfinished}
      >
        <div class="details">
          {#each details as section (section.title)}
            {@render sectionView(section)}
          {/each}
        </div>
        {#if figures.length > 0}
          <div class="figures">
            {#each figures as section (section.title)}
              {@render sectionView(section)}
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .explorer {
    padding-bottom: 4rem;
  }
  /*
   * The entry is a band across the page, under its header, and the input is
   * the whole band: no box around it, and a click anywhere in it lands in
   * the input. Its padding lines its math up with the column below.
   */
  .entry {
    position: sticky;
    top: 0;
    z-index: 1;
    border-bottom: 1px solid #ccc;
    background: #fff;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.04);
  }
  .entry:focus-within {
    border-bottom-color: #2d70b3;
    box-shadow: inset 0 -2px 0 #2d70b3;
  }
  .entry :global(.math) {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    width: 100%;
    min-height: 4.5rem;
    padding: 0.9rem max(1rem, (100% - 70rem) / 2);
    border: none;
    border-radius: 0;
    outline: none;
    background: transparent;
    font-size: 1.75rem;
  }
  .column {
    max-width: 70rem;
    margin: 0 auto;
    padding: 0 1rem;
  }
  .examples {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
    margin-top: 0.75rem;
    font-size: 0.8rem;
    color: #666;
  }
  .examples button {
    padding: 0.15rem 0.5rem;
    border: 1px solid #d5d5d5;
    border-radius: 1rem;
    background: #fafafa;
    font: inherit;
    color: #333;
    cursor: pointer;
  }
  .examples button:hover {
    background: #f0f0f0;
  }
  .status {
    min-height: 1.2em;
    margin: 1rem 0 0.5rem;
    font-size: 0.8rem;
    color: #888;
  }
  /* One column: the plot comes right after how the entry was read. */
  .sections {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    transition: opacity 0.15s;
  }
  .details {
    display: contents;
  }
  .details > :global(section) {
    order: 2;
  }
  .details > :global(section:first-child) {
    order: 0;
  }
  .figures {
    order: 1;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  /* Two columns: the plots beside the rest, kept in view. */
  @media (min-width: 60rem) {
    .sections.split {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
      align-items: start;
    }
    .split .details {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .split .figures {
      position: sticky;
      top: 1rem;
    }
  }
  .stale {
    opacity: 0.6;
  }
  .stuck {
    color: #b3261e;
  }
  .stuck code {
    font-size: 0.95em;
  }
  section {
    padding: 0.75rem 1rem;
    border: 1px solid #e3e3e3;
    border-radius: 0.5rem;
    background: #fff;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: 0.85rem;
    font-weight: 600;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: #555;
  }
  .text {
    margin: -0.25rem 0 0.5rem;
    font-size: 0.8rem;
    color: #777;
  }
  dl {
    display: grid;
    grid-template-columns: minmax(6rem, max-content) 1fr;
    gap: 0.35rem 1rem;
    margin: 0;
  }
  dt {
    font-size: 0.85rem;
    color: #666;
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  /* In the math's font, so words sit well beside written math. */
  .value {
    font-family: "stix-two", serif;
    font-size: 1.15rem;
  }
  .detail {
    margin-left: 0.6rem;
    font-size: 0.8rem;
    color: #888;
  }
  section .plot + dl {
    margin-top: 0.75rem;
  }
</style>
