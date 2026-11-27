<script lang="ts">
  // A strand or struct shown two ways, read-only: as TypeScript with the
  // package's helpers, and as JSON. The tabs match the editor's.
  import type { Strand } from "@math-libraries/strands";
  import type { Node } from "@math-libraries/structs";
  import {
    strandsJsonLanguage,
    strandsLanguage,
    structsJsonLanguage,
    structsLanguage,
  } from "./code";
  import CodeEditor from "./CodeEditor.svelte";
  import { printStrand, printStruct } from "./print-code";

  interface Props {
    kind: "strand" | "struct";
    file: string;
    value: unknown;
    tab: "typescript" | "json";
    ontab: (tab: "typescript" | "json") => void;
    /** What the value is parsed from, as "the LaTeX". */
    lockedBy?: string;
    /** Makes the value editable, as by turning off what it's parsed from. */
    onunlock?: () => void;
  }

  let { kind, file, value, tab, ontab, lockedBy, onunlock }: Props = $props();

  const text = $derived.by(() => {
    if (tab === "json") return JSON.stringify(value, null, 2);
    try {
      return kind === "struct"
        ? printStruct(value as Node)
        : printStrand(value as Strand);
    } catch {
      return JSON.stringify(value, null, 2);
    }
  });
</script>

<div class="value-editor">
  <div class="code-tabs" role="tablist" aria-label="Code as">
    <button
      role="tab"
      aria-selected={tab === "typescript"}
      onclick={() => ontab("typescript")}>TypeScript</button
    >
    <button
      role="tab"
      aria-selected={tab === "json"}
      onclick={() => ontab("json")}>JSON</button
    >
    {#if onunlock}
      <button
        class="unlock"
        title="Parsed from {lockedBy ??
          'the level above'}. Unlock to type it yourself: the levels above turn off."
        onclick={onunlock}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" />
          <path class="shackle" d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
        </svg>
        <span>Read-only ·</span>
        <span class="action">Unlock</span>
      </button>
    {:else}
      <span class="code-tabs-note">Read-only</span>
    {/if}
  </div>
  {#key tab}
    <CodeEditor
      file="{file}.{tab === 'json' ? 'json.' : ''}ts"
      language={kind === "struct"
        ? tab === "json"
          ? structsJsonLanguage
          : structsLanguage
        : tab === "json"
          ? strandsJsonLanguage
          : strandsLanguage}
      code={text}
      readonly
    />
  {/key}
</div>

<style>
  .unlock {
    display: flex;
    align-items: center;
    gap: 5px;
    margin-left: auto;
    color: #999 !important;
  }
  .unlock svg {
    width: 12px;
    height: 12px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.3;
  }
  .unlock .action {
    color: #2d70b3;
  }
  .unlock:hover,
  .unlock:focus-visible {
    background: #e8f0f8 !important;
    color: #2d70b3 !important;
  }
  .unlock .shackle {
    transition: transform 0.15s;
  }
  .unlock:hover .shackle,
  .unlock:focus-visible .shackle {
    transform: translate(2.5px, -1px);
  }
</style>
