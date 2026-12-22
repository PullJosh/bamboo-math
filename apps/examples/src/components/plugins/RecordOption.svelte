<script lang="ts">
  // Edits an option that maps strings to strings, or to `null` to remove a
  // default, such as `typing`'s `keyMap`.

  let {
    keyLabel,
    valueLabel,
    onchange,
  }: {
    keyLabel: string;
    valueLabel: string;
    /** Called with the finished entries, or `undefined` when there are none. */
    onchange: (record: Record<string, string | null> | undefined) => void;
  } = $props();

  let entries = $state<{ key: string; value: string; none: boolean }[]>([]);

  const report = () => {
    const finished = entries.filter(
      ({ key, value, none }) => key !== "" && (none || value !== ""),
    );
    onchange(
      finished.length === 0
        ? undefined
        : Object.fromEntries(
            finished.map(({ key, value, none }) => [key, none ? null : value]),
          ),
    );
  };
</script>

{#each entries as entry, index (entry)}
  <div>
    <label>
      {keyLabel}
      <input type="text" size="6" bind:value={entry.key} oninput={report} />
    </label>
    <label>
      {valueLabel}
      <input
        type="text"
        size="10"
        disabled={entry.none}
        bind:value={entry.value}
        oninput={report}
      />
    </label>
    <label>
      <input type="checkbox" bind:checked={entry.none} onchange={report} />
      <code>null</code>
    </label>
    <button
      type="button"
      onclick={() => {
        entries.splice(index, 1);
        report();
      }}
    >
      Remove
    </button>
  </div>
{/each}
<button
  type="button"
  onclick={() => entries.push({ key: "", value: "", none: false })}
>
  Add an entry
</button>
