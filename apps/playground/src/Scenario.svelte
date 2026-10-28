<script lang="ts">
  import "@math-libraries/input/dom/base.css";
  import "@math-libraries/input/dom/renderers.css";
  import {
    defaultPreferences,
    rangeOf,
    sameRange,
  } from "@math-libraries/input";
  import { MathInput } from "@math-libraries/input-svelte";
  import { beadTypes } from "./bead-types.js";
  import { inputConfig } from "./config.js";
  import EditingOptions from "./EditingOptions.svelte";
  import { keyGlyph, platform } from "./keys.js";
  import { expectedText } from "./lab/checks.js";
  import {
    formatContents,
    formatSelection,
    formatStep,
    sameSelection,
  } from "./format.js";
  import {
    currentIndex,
    currentScenario,
    mark,
    run,
    setComment,
    step,
  } from "./review.svelte.js";
  import "./renderers.css";
  import { readers, runReaders } from "./readers.js";
  import { renderers } from "./renderers.js";
  import { scenarios } from "./scenarios.js";
  import { keyName, saved } from "./store.svelte.js";
  import type { ExpectedEditAnnouncement } from "@math-libraries/input/fixtures";

  const scenario = $derived(currentScenario());
  const done = $derived(run.step >= scenario.steps.length);
  const markValue = $derived(saved.marks[scenario.id]);
  const next = $derived(scenario.steps[run.step]);
  const config = inputConfig();
  // Every preference is the scenario's, whatever the reviewer chose elsewhere.
  const preferences = $derived({
    ...defaultPreferences,
    ...scenario.preferences,
  });

  // The input only shows the state the scenario runner is at.
  $effect(() => {
    if (run.input) run.input.state = run.state;
  });

  /**
   * What a screen reader should say, at the scenario's verbosity: the words,
   * `null` for nothing, or `undefined` when the scenario doesn't check it.
   */
  function says(
    expected: ExpectedEditAnnouncement | undefined,
  ): string | null | undefined {
    return expectedText(
      expected,
      scenario.platform ?? platform,
      preferences.verbosity,
    );
  }

  /** How step `i` went, if it differs from what the scenario expects. */
  function mismatch(i: number): string | null {
    const actual = run.actual[i];
    if (!actual) return null;
    const expected = scenario.steps[i];
    const range = rangeOf(actual.root, actual.selection, { beadTypes });
    const differs =
      !sameSelection(actual.selection, expected.selection) ||
      (expected.range !== undefined && !sameRange(range, expected.range)) ||
      JSON.stringify(actual.root) !== JSON.stringify(expected.root);
    if (!differs) return null;
    const got = formatStep(actual.selection, expected.range && range);
    return scenario.kind === "editing"
      ? `${formatContents(actual.root)} with ${got}`
      : got;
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
  <EditingOptions options={scenario.preferences ?? {}} />
</div>

<div class="scenario-body">
  <div>
    <MathInput
      bind:input={run.input}
      {config}
      {preferences}
      platform={scenario.platform}
      {renderers}
      {readers}
      {runReaders}
      onchange={() => {
        // Only the scenario's own steps change it. Anything else, such as a
        // key the textarea moved its caret for, is put back.
        if (run.input) run.input.state = run.state;
      }}
      element="div"
      class="review-input"
      aria-label="Scenario"
    />

    <div class={["prompt", { wrong: run.hint, done: !run.hint && done }]}>
      {#if run.hint}
        {run.hint}
      {:else if done}
        All steps done. Does it feel right?
      {:else}
        Press <kbd>{keyGlyph(next.press)}</kbd>
        {keyName(next.press)}
        {#if scenario.kind === "editing"}
          <!-- Some presses, such as AltGr on a Mac or an emoji, can't be typed everywhere. -->
          <button
            type="button"
            class="quiet"
            title="Send the key press without typing it"
            onclick={() => run.press(next.press)}
          >
            Send it
          </button>
        {/if}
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
      {@render speech(says(scenario.focus), "On focus, says")}
    </li>
    {#each scenario.steps as { press, root, selection, range, announcement }, i (i)}
      {@const state =
        i < run.step ? "done" : i === run.step ? "current" : "pending"}
      {@const got = mismatch(i)}
      <li class={state}>
        <div class="step-head">
          <span class="check">
            {state === "done" ? "✓" : state === "current" ? "▶" : "○"}
          </span>
          <kbd>{keyGlyph(press)}</kbd>
          <span>{keyName(press)}</span>
          <span class="detail">
            expects
            {#if scenario.kind === "editing"}
              <code>{formatContents(root)}</code> with
            {/if}
            {formatStep(selection, range)}
          </span>
        </div>
        {@render speech(says(announcement), "Says")}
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

{#snippet speech(text: string | null | undefined, label: string)}
  {#if text !== undefined}
    <div class="says">
      {label}
      {#if text === null}
        nothing
      {:else}
        <q>{text}</q>
      {/if}
    </div>
  {/if}
{/snippet}
