<script lang="ts">
  // JSON with each bead, strand and struct inside folded shut. Opening one
  // shows its own fields, with the beads, strands and structs in it shut.
  import Self from "./JsonTree.svelte";

  let {
    value,
    name,
    last = true,
    root = true,
  }: {
    value: unknown;
    /** The key the value is under, in an object. */
    name?: string;
    /** Whether it's the last in its object or array: no comma. */
    last?: boolean;
    root?: boolean;
  } = $props();

  const isRecord = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null && !Array.isArray(v);
  const isBead = (v: unknown) =>
    isRecord(v) && typeof v.type === "string" && isRecord(v.slots);
  const isStruct = (v: unknown) => isRecord(v) && typeof v.kind === "string";
  const isStrand = (v: unknown) =>
    Array.isArray(v) && v.length > 0 && v.every(isBead);

  /** Whether it's a piece of its own, folded at first. */
  const piece = $derived(isBead(value) || isStruct(value) || isStrand(value));
  // svelte-ignore state_referenced_locally
  let open = $state(
    root || !(isBead(value) || isStruct(value) || isStrand(value)),
  );

  const entries = $derived(
    Array.isArray(value)
      ? value.map((v) => [undefined, v] as const)
      : isRecord(value)
        ? Object.entries(value).filter(([, v]) => v !== undefined)
        : [],
  );
  const brackets = $derived(Array.isArray(value) ? ["[", "]"] : ["{", "}"]);

  /** What a shut piece says about itself. */
  const summary = $derived.by(() => {
    if (isStrand(value)) {
      const n = (value as unknown[]).length;
      return `${n} bead${n === 1 ? "" : "s"}`;
    }
    const record = value as Record<string, unknown>;
    const char = (record.properties as Record<string, unknown> | undefined)
      ?.value;
    if (isBead(value)) {
      return `"type": ${JSON.stringify(record.type)}${typeof char === "string" ? `, ${JSON.stringify(char)}` : ""}`;
    }
    const extra =
      record.operator ?? record.name ?? record.numerator ?? record.operators;
    return `"kind": ${JSON.stringify(record.kind)}${extra !== undefined ? `, ${JSON.stringify(extra)}` : ""}`;
  });
  const comma = $derived(last ? "" : ",");
</script>

<div class="json" class:root>
  {#if typeof value !== "object" || value === null}
    <div class="line">
      {#if name !== undefined}<span class="key">{JSON.stringify(name)}</span
        >{": "}
      {/if}<span class={typeof value}>{JSON.stringify(value)}</span>{comma}
    </div>
  {:else if entries.length === 0}
    <div class="line">
      {#if name !== undefined}<span class="key">{JSON.stringify(name)}</span
        >{": "}
      {/if}{brackets[0]}{brackets[1]}{comma}
    </div>
  {:else if !open}
    <div class="line">
      {#if name !== undefined}<span class="key">{JSON.stringify(name)}</span
        >{": "}
      {/if}<button
        type="button"
        class="shut"
        title="Open"
        onclick={() => (open = true)}
        >{brackets[0]} {summary} … {brackets[1]}</button
      >{comma}
    </div>
  {:else}
    <div class="line">
      {#if piece && !root}
        <button
          type="button"
          class="toggle"
          title="Fold"
          onclick={() => (open = false)}>▾</button
        >
      {/if}{#if name !== undefined}<span class="key"
          >{JSON.stringify(name)}</span
        >{": "}
      {/if}{brackets[0]}
    </div>
    <div class="inside">
      {#each entries as [key, child], i (key ?? i)}
        <Self
          value={child}
          name={key}
          last={i === entries.length - 1}
          root={false}
        />
      {/each}
    </div>
    <div class="line">{brackets[1]}{comma}</div>
  {/if}
</div>

<style>
  .json {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    line-height: 1.55;
    color: #1d2329;
    white-space: nowrap;
  }
  .line {
    position: relative;
  }
  .inside {
    padding-left: 2ch;
  }
  .key {
    color: #6b7480;
  }
  .string {
    color: #3a7a3a;
  }
  .number {
    color: #b35c00;
  }
  .boolean,
  .object {
    color: #7a4cc2;
  }
  .shut {
    padding: 0 3px;
    border: none;
    border-radius: 4px;
    background: #eef1f5;
    font: inherit;
    color: #6b7480;
    cursor: pointer;
  }
  .shut:hover {
    background: #dde6f1;
    color: #2d70b3;
  }
  .toggle {
    position: absolute;
    left: -1.6ch;
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    color: #9aa1a9;
    cursor: pointer;
  }
  .toggle:hover {
    color: #2d70b3;
  }
</style>
