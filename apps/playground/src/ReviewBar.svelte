<script lang="ts">
  import { scenarios, type ReviewScenario as Scenario } from "./scenarios.js";
  import { goTo } from "./review.svelte.js";
  import { commentCount, exportReport, saved } from "./store.svelte.js";

  // How far the review has got, and handing the results on.

  const total = scenarios.length;
  const good = $derived(
    scenarios.filter((s) => saved.marks[s.id] === "good").length,
  );
  const bad = $derived(
    scenarios.filter((s) => saved.marks[s.id] === "bad").length,
  );
  const unreviewed = $derived(total - good - bad);
  const comments = $derived(commentCount(saved));

  /** Opens the first scenario a count in the progress text counts. */
  function jumpTo(counts: (scenario: Scenario) => boolean): void {
    const index = scenarios.findIndex(counts);
    if (index !== -1) goTo(index);
  }

  let dialog: HTMLDialogElement;
  let copied = $state(false);
  const report = $derived(exportReport(saved, scenarios));

  async function copy(): Promise<void> {
    const area = dialog.querySelector("textarea")!;
    try {
      await navigator.clipboard.writeText(report);
    } catch {
      area.select();
      document.execCommand("copy");
    }
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<div class="review-bar">
  <div class="bar" title="{good + bad} of {total} reviewed">
    <span class="bar-good" style:width="{(100 * good) / total}%"></span>
    <span class="bar-bad" style:width="{(100 * bad) / total}%"></span>
  </div>
  <span class="progress-text">
    <span class="status good">✓</span>
    {good} right ·
    <button
      type="button"
      class="jump-link"
      disabled={bad === 0}
      title="Go to the first scenario marked wrong"
      onclick={() => jumpTo((s) => saved.marks[s.id] === "bad")}
    >
      <span class="status bad">✗</span>
      {bad} wrong
    </button>
    ·
    <button
      type="button"
      class="jump-link"
      disabled={unreviewed === 0}
      title="Go to the first unreviewed scenario"
      onclick={() => jumpTo((s) => !saved.marks[s.id])}
    >
      {unreviewed} unreviewed
    </button>
    of {total} · {comments} comment{comments === 1 ? "" : "s"}
  </span>
  <button type="button" class="primary" onclick={() => dialog.showModal()}>
    Export comments
  </button>
</div>

<dialog
  bind:this={dialog}
  class="export"
  onclick={(event) => event.target === dialog && dialog.close()}
>
  <div class="export-head">
    <h2>Export comments</h2>
    <button type="button" onclick={() => dialog.close()}>Close</button>
  </div>
  <p>
    Everything marked ✗ (with all its steps), then every other commented
    scenario. Paste it to an agent as-is.
  </p>
  <textarea readonly rows="16" value={report}></textarea>
  <div>
    <button type="button" class="primary" onclick={copy}>Copy</button>
    {#if copied}<span class="copied">Copied</span>{/if}
  </div>
</dialog>
