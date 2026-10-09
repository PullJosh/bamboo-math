<script lang="ts">
  import { rangeOf, sameRange } from "@math-libraries/input";
  import { scenarios } from "@math-libraries/input/fixtures";
  import { beadTypes } from "./bead-types.js";
  import EditingOptions from "./EditingOptions.svelte";
  import { keyGlyphs } from "./keys.js";
  import { formatSelection, formatStep, sameSelection } from "./render.js";
  import {
    currentIndex,
    currentScenario,
    mark,
    run,
    setComment,
    step,
  } from "./review.svelte.js";
  import Stage from "./Stage.svelte";
  import { keyName, saved } from "./store.svelte.js";

  const scenario = $derived(currentScenario());
  const done = $derived(run.step >= scenario.steps.length);
  const markValue = $derived(saved.marks[scenario.id]);
  const next = $derived(scenario.steps[run.step]);

  /** How step `i` went, if it differs from what the scenario expects. */
  function mismatch(i: number): string | null {
    const actual = run.actual[i];
    if (!actual) return null;
    const expected = scenario.steps[i];
    const range = rangeOf(scenario.root, actual, {
      beadTypes,
      options: scenario.options,
    });
    const differs =
      !sameSelection(actual, expected.expected) ||
      (expected.range !== undefined && !sameRange(range, expected.range));
    return differs ? formatStep(actual, expected.range && range) : null;
  }
</script>

<div class="title-row">
  <div>
    <div class="crumbs">{scenario.groups.join(" › ")}</div>
    <h2>{scenario.name}</h2>
  </div>
  <div class="pager">
    <button
      type="button"
      onclick={() => step(-1)}
      title="Previous scenario"
      aria-label="Previous scenario"
    >
      ◀ <kbd>[</kbd>
    </button>
    <span>{currentIndex() + 1} of {scenarios.length}</span>
    <button
      type="button"
      onclick={() => step(1)}
      title="Next scenario"
      aria-label="Next scenario"
    >
      <kbd>]</kbd> ▶
    </button>
  </div>
</div>
<div class="meta">
  <code>{scenario.expression}</code>
  <EditingOptions options={scenario.options ?? {}} />
</div>

<div class="scenario-body">
  <div>
    <Stage
      root={scenario.root}
      selection={run.selection}
      options={scenario.options}
    />

    <div class={["prompt", { wrong: run.hint, done: !run.hint && done }]}>
      {#if run.hint}
        {run.hint}
      {:else if done}
        All steps done. Does it feel right?
      {:else}
        Press <kbd>{(next.shift ? "⇧" : "") + keyGlyphs[next.key]}</kbd>
        {keyName(next.key, next.shift)}
      {/if}
    </div>

    <div class="controls">
      <button
        type="button"
        class={["mark good", { active: markValue === "good" }]}
        disabled={!done && markValue !== "good"}
        title={done ? "" : "Finish every step first"}
        onclick={() => mark("good")}
      >
        ✓ Feels right
      </button>
      <button
        type="button"
        class={["mark bad", { active: markValue === "bad" }]}
        onclick={() => mark("bad")}
      >
        ✗ Feels wrong
      </button>
      <button type="button" class="quiet" onclick={() => run.reset()}>
        ↺ Start over
      </button>
    </div>
  </div>
  <ol class="steps">
    <li class="start">
      <div class="step-head">
        <span class="check">•</span>
        <span>Start</span>
        <span class="detail">{formatSelection(scenario.start)}</span>
      </div>
    </li>
    {#each scenario.steps as { key, shift, expected, range }, i (i)}
      {@const state =
        i < run.step ? "done" : i === run.step ? "current" : "pending"}
      {@const got = mismatch(i)}
      <li class={state}>
        <div class="step-head">
          <span class="check">
            {state === "done" ? "✓" : state === "current" ? "▶" : "○"}
          </span>
          <kbd>{(shift ? "⇧" : "") + keyGlyphs[key]}</kbd>
          <span>{keyName(key, shift)}</span>
          <span class="detail">expects {formatStep(expected, range)}</span>
        </div>
        {#if got}
          <div class="mismatch">Differs from the test: got {got}</div>
        {/if}
        <textarea
          rows="1"
          placeholder="Comment on step {i + 1}…"
          data-step={i}
          value={saved.comments[scenario.id]?.[i] ?? ""}
          oninput={(event) =>
            setComment(scenario.id, i, event.currentTarget.value)}></textarea>
      </li>
    {/each}
  </ol>
</div>
