<script lang="ts">
  import type { Node } from "@math-libraries/structs";
  import Code from "../structs/Code.svelte";
  import { editorHref } from "./editor.js";
  import type { Example } from "./examples.js";
  import Result from "./Result.svelte";
  import { run } from "./run.js";

  let { example }: { example: Example } = $props();

  const input = $derived.by(() => {
    const outcome = run(example.input);
    if (!outcome.ok) throw outcome.error;
    return outcome.value as Node;
  });
  const outcome = $derived(run(example.code, input));
</script>

<article class="card" data-kind={example.kind}>
  <div class="card-head">
    <h3>{example.title}</h3>
    <a
      class="open-editor"
      href={editorHref(example)}
      title="Open this card's input and code in the editor"
    >
      Open in editor
    </a>
  </div>
  <Code code={example.input} label="Input" />
  <Code code={example.code} label="Code" />

  <Result {input} {outcome} expectError={example.kind === "error"} />

  {#if example.note}
    <p class="note">{example.note}</p>
  {/if}
</article>
