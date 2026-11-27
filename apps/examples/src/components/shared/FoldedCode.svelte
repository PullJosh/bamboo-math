<script lang="ts">
  // TypeScript with its deeper parts folded to `name(…)`. Clicking a fold
  // opens it; the parts inside it stay folded until they're clicked too.
  import { allOpen, firstOpen, outline } from "./code-outline";
  import { docOf } from "./print-code";
  import type { Inspected } from "./inspect.svelte";

  let { target }: { target: Inspected } = $props();

  const doc = $derived(docOf(target));
  // Reset with each new piece: the key around this component remakes it.
  // svelte-ignore state_referenced_locally
  let open = $state.raw(firstOpen(docOf(target)));
  const segments = $derived(outline(doc, open));
  const folded = $derived(segments.some((s) => typeof s !== "string"));

  const tokens =
    /("(?:[^"\\]|\\.)*")|(-?\d+n?\b)|([A-Za-z_$][\w$.]*)(?=\()|\b(null|true|false)\b|([A-Za-z_$][\w$]*)(?=: )/g;

  /** Text split into tokens to colour. */
  function highlight(text: string) {
    const parts: { text: string; kind?: string }[] = [];
    let at = 0;
    for (const match of text.matchAll(tokens)) {
      if (match.index > at) parts.push({ text: text.slice(at, match.index) });
      const kind = match[1]
        ? "string"
        : match[2]
          ? "number"
          : match[3]
            ? "call"
            : match[4]
              ? "keyword"
              : "key";
      parts.push({ text: match[0], kind });
      at = match.index + match[0].length;
    }
    if (at < text.length) parts.push({ text: text.slice(at) });
    return parts;
  }
</script>

<div class="folded-code">
  <pre>{#each segments as segment, i (i)}{#if typeof segment === "string"}{#each highlight(segment) as part, j (j)}{#if part.kind}<span
              class={part.kind}>{part.text}</span
            >{:else}{part.text}{/if}{/each}{:else}<button
          type="button"
          class="fold"
          title="Show what's inside"
          onclick={() => (open = new Set([...open, segment.path]))}
          >{segment.text}</button
        >{/if}{/each}</pre>
  {#if folded}
    <button type="button" class="all" onclick={() => (open = allOpen(doc))}
      >Show all</button
    >
  {/if}
</div>

<style>
  pre {
    margin: 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
    line-height: 1.55;
    white-space: pre;
    color: #1d2329;
  }
  .call {
    color: #2d70b3;
  }
  .string {
    color: #3a7a3a;
  }
  .number {
    color: #b35c00;
  }
  .keyword {
    color: #7a4cc2;
  }
  .key {
    color: #6b7480;
  }
  .fold {
    padding: 0 3px;
    border: none;
    border-radius: 4px;
    background: #eef1f5;
    font: inherit;
    color: #6b7480;
    cursor: pointer;
  }
  .fold:hover {
    background: #dde6f1;
    color: #2d70b3;
  }
  .all {
    margin-top: 6px;
    padding: 0;
    border: none;
    background: none;
    font-size: 11px;
    color: #2d70b3;
    cursor: pointer;
  }
</style>
