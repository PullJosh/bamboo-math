<script lang="ts">
  import { scenarios, type ReviewScenario as Scenario } from "./scenarios.js";
  import { currentScenario, goTo, matchesFilter } from "./review.svelte.js";
  import { commentsOf, saved, statusOf, type Status } from "./store.svelte.js";

  const statuses: { status: Status; glyph: string; label: string }[] = [
    { status: "good", glyph: "✓", label: "Right" },
    { status: "bad", glyph: "✗", label: "Wrong" },
    { status: "unreviewed", glyph: "○", label: "Unreviewed" },
  ];

  const glyphs: Record<Status, string> = {
    good: "✓",
    bad: "✗",
    unreviewed: "○",
  };

  const current = $derived(currentScenario());
  // The current scenario stays listed, so it doesn't vanish while being
  // marked or commented on.
  const listed = $derived(
    scenarios.filter((s) => s === current || matchesFilter(s)),
  );
  const filtering = $derived(
    saved.filter.statuses.length > 0 || saved.filter.comments,
  );

  const hasComments = (s: Scenario) => commentsOf(saved, s.id).length > 0;
  const group = (s: Scenario) => s.groups.join(" › ");

  function toggle(status: Status): void {
    const { statuses } = saved.filter;
    const index = statuses.indexOf(status);
    if (index === -1) statuses.push(status);
    else statuses.splice(index, 1);
  }
</script>

<div class="filters">
  {#each statuses as { status, glyph, label } (status)}
    <button
      type="button"
      class="chip"
      aria-pressed={saved.filter.statuses.includes(status)}
      onclick={() => toggle(status)}
    >
      <span class="status {status}">{glyph}</span>
      {label}
      <span class="chip-count">
        {scenarios.filter((s) => statusOf(saved, s.id) === status).length}
      </span>
    </button>
  {/each}
  <button
    type="button"
    class="chip"
    aria-pressed={saved.filter.comments}
    onclick={() => (saved.filter.comments = !saved.filter.comments)}
  >
    💬 Commented
    <span class="chip-count">{scenarios.filter(hasComments).length}</span>
  </button>
  {#if filtering}
    <div class="filter-summary">
      Showing {scenarios.filter(matchesFilter).length} of {scenarios.length}
      ·
      <button
        type="button"
        class="jump-link"
        onclick={() => (saved.filter = { statuses: [], comments: false })}
      >
        Show all
      </button>
    </div>
  {/if}
</div>

{#each listed as scenario, i (scenario.id)}
  {@const status = statusOf(saved, scenario.id)}
  {#if i === 0 || group(listed[i - 1]) !== group(scenario)}
    <div class="group">{group(scenario)}</div>
  {/if}
  <button
    type="button"
    class={["item", { current: scenario === current }]}
    onclick={() => goTo(scenarios.indexOf(scenario))}
    {@attach scenario === current &&
      ((node) => node.scrollIntoView({ block: "nearest" }))}
  >
    <span class="status {status}">{glyphs[status]}</span>
    <span class="name">{scenario.name}</span>
    {#if hasComments(scenario)}<span title="Has comments">💬</span>{/if}
  </button>
{/each}
{#if !listed.some(matchesFilter)}
  <p class="empty-list">No other scenarios match these filters.</p>
{/if}
