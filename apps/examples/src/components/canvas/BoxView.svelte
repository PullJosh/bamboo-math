<script lang="ts">
  // One box: its header (the drag handle), the call it makes, what it holds,
  // and a preview of its output. Its ports are found by the canvas through
  // their data attributes.
  import { MathInput } from "@math-libraries/input-svelte";
  import { toDebugString, type Node } from "@math-libraries/structs";
  import type { Strand } from "@math-libraries/strands";
  import {
    strandsJsonLanguage,
    strandsLanguage,
    structsJsonLanguage,
    structsLanguage,
    type CodeResult,
  } from "../shared/code";
  import CodeEditor from "../shared/CodeEditor.svelte";
  import { printStrand, printStruct } from "../shared/print-code";
  import ValueEditor from "../shared/ValueEditor.svelte";
  import type { Box, Point } from "./graph";
  import { kinds, type BoxData, type Output } from "./kinds";
  import LatexPreview from "../shared/LatexPreview.svelte";
  import StrandView from "../shared/StrandView.svelte";
  import StructView from "../shared/StructView.svelte";

  interface Props {
    box: Box;
    position: Point;
    output: Output | undefined;
    selected: boolean;
    /** Which inputs have a wire into them. */
    connected: readonly boolean[];
    onchange: (data: BoxData) => void;
    onremove: () => void;
    onsize: (size: { width: number; height: number }) => void;
    /** What a code box's code gives each time it runs. */
    onresult: (result: CodeResult) => void;
  }

  let {
    box,
    position,
    output,
    selected,
    connected,
    onchange,
    onremove,
    onsize,
    onresult,
  }: Props = $props();

  const kind = $derived(kinds[box.kind]);
  let tab = $state<"structure" | "typescript" | "json">("structure");
  let width = $state(0);
  let height = $state(0);

  $effect(() => {
    if (width > 0) onsize({ width, height });
  });

  /** A preview's value as code, for its TypeScript and JSON tabs. */
  const code = $derived.by(() => {
    const value = output?.value;
    if (tab === "structure" || value === undefined) return "";
    if (tab === "typescript") {
      try {
        return box.kind === "strandPreview"
          ? printStrand(value as Strand)
          : printStruct(value as Node);
      } catch {
        // Written as JSON, which is TypeScript too.
      }
    }
    return JSON.stringify(value, null, 2);
  });
  const codeLanguage = $derived(
    box.kind === "strandPreview"
      ? tab === "json"
        ? strandsJsonLanguage
        : strandsLanguage
      : tab === "json"
        ? structsJsonLanguage
        : structsLanguage,
  );
</script>

<div
  class="box"
  class:selected
  class:code={kind.name === "structCode" || kind.name === "strandCode"}
  class:conversion={kind.role === "conversion"}
  data-box={box.id}
  style:transform="translate({position.x}px, {position.y}px)"
  bind:offsetWidth={width}
  bind:offsetHeight={height}
>
  <header data-drag={box.id}>
    <span class="title">{kind.title}</span>
    <span class="package">{kind.package}</span>
    <button
      class="remove"
      title="Remove box"
      aria-label="Remove {kind.title} box"
      onclick={onremove}>×</button
    >
  </header>

  {#each kind.inputs as type, index (index)}
    <span
      class="port in {type}"
      class:connected={connected[index]}
      style:top="{16 + index * 24}px"
      title="{type} in"
      data-port={box.id}
      data-dir="in"
      data-index={index}
      data-type={type}
    ></span>
  {/each}
  {#if kind.output}
    <span
      class="port out {kind.output}"
      title="{kind.output} out"
      data-port={box.id}
      data-dir="out"
      data-index="0"
      data-type={kind.output}
    ></span>
  {/if}

  {#if kind.call}
    <code class="call">{kind.call}</code>
  {/if}

  {#if box.kind === "structCode" || box.kind === "strandCode"}
    <div class="source">
      <ValueEditor
        kind={box.kind === "structCode" ? "struct" : "strand"}
        file="/box-{box.id}"
        data={{ ...box.data, code: box.data.code ?? "" }}
        onchange={(patch) => onchange({ ...box.data, ...patch })}
        {onresult}
      />
    </div>
  {:else if box.kind === "mathInput"}
    <div class="source math">
      <MathInput
        value={box.data.strand ?? []}
        element="div"
        class="math"
        aria-label="Math"
        onchange={(state) => onchange({ ...box.data, strand: state.root })}
      />
    </div>
  {:else if box.kind === "latexText"}
    <div class="source">
      <textarea
        class="latex"
        rows="1"
        spellcheck="false"
        aria-label="LaTeX"
        value={box.data.text ?? ""}
        oninput={(event) =>
          onchange({ ...box.data, text: event.currentTarget.value })}
      ></textarea>
    </div>
  {/if}

  {#snippet status()}
    {#if output?.error}
      <p class="error">{output.error}</p>
    {:else if output?.waiting}
      <p class="waiting">{output.waiting}</p>
    {/if}
    {#if output?.notes && output.notes.length > 0}
      <ul class="notes">
        {#each output.notes as note, i (i)}
          <li>
            <span class="note-label">{note.label}</span>
            {#if note.detail}<span>{note.detail}</span>{/if}
            {#if note.struct}
              <code>{toDebugString(note.struct as Node)}</code>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/snippet}

  {#if kind.role === "preview"}
    <div class="output">
      {#if output?.value === undefined}
        {@render status()}
      {:else if box.kind === "textPreview"}
        <pre class="text-output scrolls">{String(output.value)}</pre>
      {:else if box.kind === "latexPreview"}
        <LatexPreview latex={String(output.value)} />
        <pre class="latex-source">{String(output.value)}</pre>
      {:else}
        <div class="tabs" role="tablist">
          <button
            role="tab"
            aria-selected={tab === "structure"}
            onclick={() => (tab = "structure")}>Structure</button
          >
          <button
            role="tab"
            aria-selected={tab === "typescript"}
            onclick={() => (tab = "typescript")}>TypeScript</button
          >
          <button
            role="tab"
            aria-selected={tab === "json"}
            onclick={() => (tab = "json")}>JSON</button
          >
        </div>
        <div class="preview scrolls">
          {#if tab !== "structure"}
            <div class="code-preview">
              {#key tab}
                <CodeEditor
                  file="/preview-{box.id}.{tab === 'json' ? 'json.' : ''}ts"
                  language={codeLanguage}
                  {code}
                  readonly
                />
              {/key}
            </div>
          {:else if box.kind === "strandPreview" && Array.isArray(output.value)}
            <StrandView strand={output.value} />
          {:else if box.kind === "strandPreview"}
            <p class="error">Not a strand: a strand is an array of beads.</p>
          {:else}
            <StructView node={output.value} />
          {/if}
        </div>
      {/if}
    </div>
  {:else if output && (output.error || output.waiting || output.notes?.length)}
    <div class="output status">
      {@render status()}
    </div>
  {/if}
</div>

<style>
  .box {
    position: absolute;
    top: 0;
    left: 0;
    width: max-content;
    min-width: 240px;
    max-width: 720px;
    border: 1px solid #dcdfe3;
    border-radius: 10px;
    background: #fff;
    box-shadow:
      0 1px 2px rgb(0 0 0 / 0.04),
      0 4px 16px rgb(0 0 0 / 0.04);
  }
  .box.code {
    width: 400px;
  }
  .box.selected {
    border-color: #2d70b3;
    box-shadow:
      0 0 0 3px rgb(45 112 179 / 0.15),
      0 4px 16px rgb(0 0 0 / 0.06);
  }
  header {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 32px;
    padding: 0 8px 0 14px;
    cursor: grab;
    user-select: none;
  }
  header:active {
    cursor: grabbing;
  }
  .title {
    font-size: 13px;
    font-weight: 600;
    color: #222;
  }
  .package {
    font-size: 11px;
    color: #9aa1a9;
  }
  .remove {
    margin-left: auto;
    width: 22px;
    height: 22px;
    border: none;
    border-radius: 5px;
    background: none;
    color: #aaa;
    font-size: 16px;
    line-height: 1;
    cursor: pointer;
    opacity: 0;
  }
  .box:hover .remove,
  .remove:focus-visible {
    opacity: 1;
  }
  .remove:hover {
    background: #f1f2f4;
    color: #444;
  }
  .call {
    display: block;
    margin: -4px 14px 8px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    color: #7a828b;
    white-space: pre;
  }
  .source {
    border-top: 1px solid #eef0f2;
  }
  .source.math {
    padding: 10px 14px;
  }
  .source.math :global(.math) {
    display: block;
    min-height: 1.6em;
    font-size: 1.4rem;
  }
  /* A conversion is its call and its ports: nothing to show but trouble. */
  .box.conversion {
    min-width: 0;
  }
  .box.conversion .call {
    margin-bottom: 10px;
  }
  .latex-source {
    margin: 8px 0 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11.5px;
    color: #888;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .latex {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    padding: 8px 12px;
    border: none;
    background: none;
    color: #222;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12.5px;
    line-height: 1.55;
    white-space: pre-wrap;
    word-break: break-word;
    field-sizing: content;
    resize: none;
    outline: none;
  }
  .output.status {
    padding: 6px 14px 8px;
  }
  .output {
    padding: 8px 14px 12px;
    border-top: 1px solid #eef0f2;
    background: #fbfbfc;
    border-radius: 0 0 10px 10px;
  }
  .error,
  .waiting {
    margin: 0;
    font-size: 12px;
  }
  .error {
    color: #c0392b;
  }
  .waiting {
    color: #999;
    font-style: italic;
  }
  .notes {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
    font-size: 11px;
    color: #666;
  }
  .notes li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px;
  }
  .note-label {
    padding: 0 5px;
    border-radius: 4px;
    background: #fdecea;
    color: #b0352a;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  .notes code {
    font-size: 11px;
  }
  .text-output {
    margin: 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12.5px;
    white-space: pre-wrap;
    word-break: break-word;
    color: #222;
  }
  .code-preview {
    margin: 0 -14px;
  }
  .text-output {
    max-height: 320px;
    overflow: auto;
  }
  .tabs {
    display: flex;
    gap: 2px;
    margin-bottom: 8px;
  }
  .tabs button {
    padding: 1px 8px;
    border: none;
    border-radius: 5px;
    background: none;
    font: inherit;
    font-size: 11px;
    color: #8a929b;
    cursor: pointer;
  }
  .tabs button:hover {
    color: #333;
  }
  .tabs button[aria-selected="true"] {
    background: #eceef1;
    color: #222;
  }
  .preview {
    max-height: 420px;
    overflow: auto;
  }

  .port {
    position: absolute;
    width: 11px;
    height: 11px;
    margin-top: -6px;
    border: 2px solid var(--type);
    border-radius: 50%;
    background: #fff;
    box-sizing: border-box;
    cursor: crosshair;
    z-index: 1;
  }
  .port::before {
    content: "";
    position: absolute;
    inset: -8px;
    border-radius: 50%;
  }
  .port:hover,
  .port.connected,
  .port.out {
    background: var(--type);
  }
  .port.in {
    left: -6px;
  }
  .port.out {
    right: -6px;
    top: 16px;
  }
  .port.strand {
    --type: var(--strand);
  }
  .port.struct {
    --type: var(--struct);
  }
  .port.text {
    --type: var(--text);
  }
</style>
