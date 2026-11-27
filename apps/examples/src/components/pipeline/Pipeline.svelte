<script lang="ts">
  // LaTeX → strand → struct, top to bottom. The levels that are on are a
  // run of them: the first is typed, and each after it is parsed from the
  // one above. Every level shows its code on the left and a preview on the
  // right.
  import type { Strand } from "@math-libraries/strands";
  import { toDebugString, type Node } from "@math-libraries/structs";
  import { valueProblem, type CodeData, type CodeResult } from "../shared/code";
  import { printStrand, printStruct } from "../shared/print-code";
  import ValueEditor from "../shared/ValueEditor.svelte";
  import ValueView from "../shared/ValueView.svelte";
  import {
    defaultLatexSettings,
    defaultStructsSettings,
    latexCallCode,
    parseStrand,
    readLatex,
    strandToLatex,
    structsCallCode,
    type Parsed,
  } from "../shared/conversions";
  import LatexPreview from "../shared/LatexPreview.svelte";
  import InspectArea from "../shared/InspectArea.svelte";
  import LightNest from "../preview-designs/LightNest.svelte";
  import LightStrand from "../preview-designs/LightStrand.svelte";
  import { strandTree, structTree } from "../preview-designs/model";
  import LatexSettings from "./LatexSettings.svelte";
  import {
    levels,
    levelTitles,
    loadState,
    saveState,
    type PipelineState,
  } from "./state";
  import StructsSettings from "./StructsSettings.svelte";

  let pipeline = $state.raw<PipelineState>(loadState());
  const update = (patch: Partial<PipelineState>) =>
    (pipeline = { ...pipeline, ...patch });

  $effect(() => {
    const snapshot = pipeline;
    const timer = setTimeout(() => saveState(snapshot), 300);
    return () => clearTimeout(timer);
  });

  const isOn = (index: number) =>
    index >= pipeline.start && index <= pipeline.end;

  // What the code typed at the first level gives, each time it runs.
  let codeResults = $state.raw<{ strand?: CodeResult; struct?: CodeResult }>(
    {},
  );

  function fromCode<T>(
    result: CodeResult | undefined,
    check: (value: unknown) => string | undefined,
  ): Parsed<T> {
    if (!result) return { waiting: "Running…", notes: [] };
    if ("empty" in result) return { waiting: "Type an expression.", notes: [] };
    if ("error" in result) return { error: result.error, notes: [] };
    const problem = check(result.value);
    if (problem) return { error: problem, notes: [] };
    return { value: result.value as T, notes: [] };
  }

  // Each level's value: typed at the first level that's on, parsed below it.

  const strand = $derived.by((): Parsed<Strand> | undefined => {
    if (!isOn(1)) return undefined;
    if (pipeline.start === 1)
      return fromCode(codeResults.strand, valueProblem.strand);
    return readLatex(pipeline.latex, pipeline.latexSettings);
  });

  const struct = $derived.by((): Parsed<Node> | undefined => {
    if (!isOn(2)) return undefined;
    if (pipeline.start === 2)
      return fromCode(codeResults.struct, valueProblem.struct);
    if (strand?.value === undefined) {
      return { waiting: "Waiting for a strand.", notes: [] };
    }
    return parseStrand(strand.value, pipeline.structsSettings);
  });

  const typeset = $derived.by(() => {
    if (strand?.value === undefined) return undefined;
    try {
      return strandToLatex(strand.value, pipeline.structsSettings);
    } catch {
      return undefined;
    }
  });

  const debugString = $derived.by(() => {
    if (struct?.value === undefined) return undefined;
    try {
      return toDebugString(struct.value);
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  });

  // Turning levels on and off keeps them a run: turning one on turns on the
  // levels between it and the others, and only the first or last can be
  // turned off. A level that becomes the first starts from what it showed.

  function canToggle(index: number): boolean {
    if (!isOn(index)) return true;
    if (pipeline.start === pipeline.end) return false;
    return index === pipeline.start || index === pipeline.end;
  }

  function toggleTitle(index: number): string {
    if (!isOn(index)) return `Turn ${levelTitles[levels[index]!]} on`;
    if (pipeline.start === pipeline.end) return "At least one level stays on";
    if (!canToggle(index)) return "Levels in the middle of the run stay on";
    return `Turn ${levelTitles[levels[index]!]} off`;
  }

  function becomeFirst(index: number): Partial<PipelineState> {
    if (index === 0 && typeset !== undefined) return { latex: typeset };
    if (index === 1 && strand?.value !== undefined) {
      return { strandEditor: editorFor(pipeline.strandEditor, strand.value) };
    }
    if (index === 2 && struct?.value !== undefined) {
      return { structEditor: editorFor(pipeline.structEditor, struct.value) };
    }
    return {};
  }

  /** An editor holding `value`, in both tabs, on the tab it was on. */
  function editorFor(editor: CodeData, value: Strand | Node): CodeData {
    const code = Array.isArray(value)
      ? printStrand(value)
      : printStruct(value as Node);
    return {
      code,
      json: JSON.stringify(value, null, 2),
      jsonFor: code,
      tab: editor.tab,
    };
  }

  const setTab = (level: "strand" | "struct", tab: "typescript" | "json") =>
    level === "strand"
      ? update({ strandEditor: { ...pipeline.strandEditor, tab } })
      : update({ structEditor: { ...pipeline.structEditor, tab } });

  /** Makes a parsed level the typed one, turning off the levels above. */
  function unlock(index: number) {
    update({ ...becomeFirst(index), start: index });
  }

  function toggle(index: number) {
    if (!canToggle(index)) return;
    if (!isOn(index)) {
      const start = Math.min(pipeline.start, index);
      update({
        ...(start < pipeline.start ? becomeFirst(start) : {}),
        start,
        end: Math.max(pipeline.end, index),
      });
    } else if (index === pipeline.start) {
      update({ ...becomeFirst(index + 1), start: index + 1 });
    } else {
      update({ end: index - 1 });
    }
  }

  // Parse settings, open at most one at a time.

  let openSettings = $state<"strand" | "struct" | undefined>();

  const latexSettingsChanged = $derived(
    JSON.stringify(pipeline.latexSettings) !==
      JSON.stringify(defaultLatexSettings),
  );
  const structsSettingsChanged = $derived(
    JSON.stringify(pipeline.structsSettings) !==
      JSON.stringify(defaultStructsSettings),
  );
  /** Bumped to reset a settings panel's own text fields. */
  let resets = $state(0);
</script>

{#snippet switchFor(index: number)}
  {@const level = levels[index]!}
  <button
    class="switch"
    role="switch"
    aria-checked={isOn(index)}
    aria-label="{levelTitles[level]} level"
    title={toggleTitle(index)}
    disabled={!canToggle(index)}
    onclick={() => toggle(index)}
  >
    <span class="knob"></span>
  </button>
{/snippet}

{#snippet settingsButton(level: "strand" | "struct", changed: boolean)}
  <button
    class="settings-button"
    class:open={openSettings === level}
    aria-expanded={openSettings === level}
    onclick={() => (openSettings = openSettings === level ? undefined : level)}
  >
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M6.6 1.5h2.8l.4 1.9 1.3.7 1.8-.7 1.4 2.4-1.4 1.3v1.6l1.4 1.3-1.4 2.4-1.8-.7-1.3.7-.4 1.9H6.6l-.4-1.9-1.3-.7-1.8.7L1.7 10l1.4-1.3V7.1L1.7 5.8l1.4-2.4 1.8.7 1.3-.7z"
      />
      <circle cx="8" cy="8" r="2.1" />
    </svg>
    Parse settings
    {#if changed}<span class="changed" title="Changed from the defaults"
      ></span>{/if}
  </button>
{/snippet}

{#snippet status(parsed: Parsed<unknown> | undefined)}
  {#if parsed?.error}
    <p class="error">{parsed.error}</p>
  {:else if parsed?.waiting}
    <p class="waiting">{parsed.waiting}</p>
  {/if}
  {#if parsed && parsed.notes.length > 0}
    <ul class="notes">
      {#each parsed.notes as note, i (i)}
        <li>
          <span class="note-label">{note.label}</span>
          {#if note.detail}<span>{note.detail}</span>{/if}
          {#if note.struct}<code>{toDebugString(note.struct)}</code>{/if}
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

<main class="pipeline">
  <!-- LaTeX -->
  <section class="level" class:off={!isOn(0)}>
    <header>
      {@render switchFor(0)}
      <h2>LaTeX</h2>
      {#if isOn(0)}<span class="role">typed</span>{/if}
    </header>
    {#if isOn(0)}
      <div class="sides">
        <div class="side">
          <h3>Code</h3>
          <textarea
            class="code-text"
            rows="1"
            spellcheck="false"
            aria-label="LaTeX"
            value={pipeline.latex}
            oninput={(event) => update({ latex: event.currentTarget.value })}
          ></textarea>
        </div>
        <div class="side preview">
          <h3>Preview</h3>
          <LatexPreview latex={pipeline.latex} />
        </div>
      </div>
    {/if}
  </section>

  {#if isOn(0) && isOn(1)}
    <div class="step" aria-hidden="true">
      <span class="line"></span>
      <code>parse(tokenizeLatex(latex), …)</code>
    </div>
  {/if}

  <!-- Strand -->
  <section class="level" class:off={!isOn(1)}>
    <header>
      {@render switchFor(1)}
      <h2>Strand</h2>
      {#if isOn(1)}
        <span class="role"
          >{pipeline.start === 1 ? "typed" : "read from the LaTeX"}</span
        >
      {/if}
      {#if isOn(1) && pipeline.start < 1}
        {@render settingsButton("strand", latexSettingsChanged)}
      {/if}
    </header>
    {#if isOn(1)}
      {#if openSettings === "strand" && pipeline.start < 1}
        <div class="settings sides">
          <div class="side">
            <h3>Call</h3>
            <pre class="code-text">{latexCallCode(pipeline.latexSettings)}</pre>
          </div>
          <div class="side form">
            <LatexSettings
              settings={pipeline.latexSettings}
              onchange={(latexSettings) => update({ latexSettings })}
            />
            <button
              class="reset"
              disabled={!latexSettingsChanged}
              onclick={() => update({ latexSettings: defaultLatexSettings })}
              >Reset to defaults</button
            >
          </div>
        </div>
      {/if}
      <div class="sides">
        <div class="side">
          <h3>Code</h3>
          {#if pipeline.start === 1}
            <div class="editor">
              <ValueEditor
                kind="strand"
                file="/pipeline-strand"
                data={pipeline.strandEditor}
                onchange={(patch) =>
                  update({
                    strandEditor: { ...pipeline.strandEditor, ...patch },
                  })}
                onresult={(result) =>
                  (codeResults = { ...codeResults, strand: result })}
              />
            </div>
          {:else if strand?.value !== undefined}
            <div class="editor scrolls">
              <ValueView
                kind="strand"
                file="/pipeline-strand-parsed"
                value={strand.value}
                tab={pipeline.strandEditor.tab ?? "typescript"}
                ontab={(tab) => setTab("strand", tab)}
                lockedBy="the LaTeX"
                onunlock={() => unlock(1)}
              />
            </div>
          {:else}
            <p class="waiting code-empty">No strand.</p>
          {/if}
        </div>
        <div class="side preview">
          <h3>Preview</h3>
          {@render status(strand)}
          {#if strand?.value !== undefined}
            <div class="scrolls">
              <InspectArea format={pipeline.strandEditor.tab ?? "typescript"}>
                <LightStrand
                  strand={strand.value}
                  beads={strandTree(strand.value)}
                />
              </InspectArea>
            </div>
            {#if typeset}
              <div class="typeset">
                <span class="caption">Written as LaTeX</span>
                <LatexPreview latex={typeset} />
              </div>
            {/if}
          {/if}
        </div>
      </div>
    {/if}
  </section>

  {#if isOn(1) && isOn(2)}
    <div class="step" aria-hidden="true">
      <span class="line"></span>
      <code>parseStructs(strand, parselets, context)</code>
    </div>
  {/if}

  <!-- Struct -->
  <section class="level" class:off={!isOn(2)}>
    <header>
      {@render switchFor(2)}
      <h2>Struct</h2>
      {#if isOn(2)}
        <span class="role"
          >{pipeline.start === 2 ? "typed" : "parsed from the strand"}</span
        >
      {/if}
      {#if isOn(2) && pipeline.start < 2}
        {@render settingsButton("struct", structsSettingsChanged)}
      {/if}
    </header>
    {#if isOn(2)}
      {#if openSettings === "struct" && pipeline.start < 2}
        <div class="settings sides">
          <div class="side">
            <h3>Call</h3>
            <pre class="code-text">{structsCallCode(
                pipeline.structsSettings,
              )}</pre>
          </div>
          <div class="side form">
            {#key resets}
              <StructsSettings
                settings={pipeline.structsSettings}
                onchange={(structsSettings) => update({ structsSettings })}
              />
            {/key}
            <button
              class="reset"
              disabled={!structsSettingsChanged}
              onclick={() => {
                update({ structsSettings: defaultStructsSettings });
                resets++;
              }}>Reset to defaults</button
            >
          </div>
        </div>
      {/if}
      <div class="sides">
        <div class="side">
          <h3>Code</h3>
          {#if pipeline.start === 2}
            <div class="editor">
              <ValueEditor
                kind="struct"
                file="/pipeline-struct"
                data={pipeline.structEditor}
                onchange={(patch) =>
                  update({
                    structEditor: { ...pipeline.structEditor, ...patch },
                  })}
                onresult={(result) =>
                  (codeResults = { ...codeResults, struct: result })}
              />
            </div>
          {:else if struct?.value !== undefined}
            <div class="editor scrolls">
              <ValueView
                kind="struct"
                file="/pipeline-struct-parsed"
                value={struct.value}
                tab={pipeline.structEditor.tab ?? "typescript"}
                ontab={(tab) => setTab("struct", tab)}
                lockedBy="the strand"
                onunlock={() => unlock(2)}
              />
            </div>
          {:else}
            <p class="waiting code-empty">No struct.</p>
          {/if}
        </div>
        <div class="side preview">
          <h3>Preview</h3>
          {@render status(struct)}
          {#if struct?.value !== undefined}
            <div class="scrolls">
              <InspectArea format={pipeline.structEditor.tab ?? "typescript"}>
                <LightNest node={structTree(struct.value)} />
              </InspectArea>
            </div>
            {#if debugString !== undefined}
              <div class="typeset">
                <span class="caption">Debug string</span>
                <code class="debug">{debugString}</code>
              </div>
            {/if}
          {/if}
        </div>
      </div>
    {/if}
  </section>
</main>

<style>
  .pipeline {
    --strand: #8a5cd0;
    --struct: #2d70b3;
    --mono: ui-monospace, SFMono-Regular, Menlo, monospace;
    display: flex;
    flex-direction: column;
    max-width: 72rem;
    margin: 0 auto;
    padding: 1.5rem 1rem 4rem;
  }
  .level {
    border: 1px solid #e3e3e3;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.04);
  }
  .level + .level {
    margin-top: 12px;
  }
  .level.off {
    border-style: dashed;
    background: transparent;
    box-shadow: none;
  }
  .level.off h2 {
    color: #999;
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 44px;
    padding: 0 12px 0 14px;
  }
  .level:not(.off) > header {
    border-bottom: 1px solid #eef0f2;
  }
  h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: #222;
  }
  .role {
    font-size: 12px;
    color: #999;
  }
  h3 {
    margin: 0 0 8px;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: #999;
  }

  .switch {
    position: relative;
    flex: none;
    width: 30px;
    height: 18px;
    padding: 0;
    border: none;
    border-radius: 9px;
    background: #d3d7dc;
    cursor: pointer;
    transition: background 0.15s;
  }
  .switch[aria-checked="true"] {
    background: #2d70b3;
  }
  .switch:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
  .knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
    transition: transform 0.15s;
  }
  .switch[aria-checked="true"] .knob {
    transform: translateX(12px);
  }

  .settings-button {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
    padding: 4px 10px;
    border: 1px solid transparent;
    border-radius: 6px;
    background: none;
    font: inherit;
    font-size: 12px;
    color: #666;
    cursor: pointer;
  }
  .settings-button:hover,
  .settings-button.open {
    border-color: #e3e3e3;
    background: #f6f7f8;
    color: #222;
  }
  .settings-button svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.2;
    stroke-linejoin: round;
  }
  .changed {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #2d70b3;
  }

  .sides {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .side {
    min-width: 0;
    padding: 12px 14px 14px;
  }
  .side + .side {
    border-left: 1px solid #eef0f2;
  }
  .preview {
    background: #fbfbfc;
  }
  .preview :global(.latex-preview) {
    font-size: 1.25rem;
  }
  .level > .sides:last-child > .preview {
    border-radius: 0 0 10px 0;
  }
  .settings {
    border-bottom: 1px solid #eef0f2;
    background: #f6f8fa;
  }
  .settings .side + .side {
    border-left-color: #e6e9ed;
  }
  @media (max-width: 760px) {
    .sides {
      grid-template-columns: minmax(0, 1fr);
    }
    .side + .side {
      border-left: none;
      border-top: 1px solid #eef0f2;
    }
  }

  .editor {
    margin: -8px -14px -14px;
  }
  /* The tabs stay in view while long code scrolls under them. */
  .editor :global(.code-tabs) {
    position: sticky;
    top: 0;
    z-index: 2;
    padding-bottom: 4px;
    background: #fff;
  }
  .code-text {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    padding: 0;
    border: none;
    background: none;
    color: #222;
    font-family: var(--mono);
    font-size: 12.5px;
    line-height: 1.55;
    white-space: pre-wrap;
    word-break: break-word;
    field-sizing: content;
    resize: none;
    outline: none;
  }
  .scrolls {
    max-height: 360px;
    overflow: auto;
  }
  .code-empty {
    margin: 0;
  }
  .typeset {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid #eef0f2;
  }
  .caption {
    display: block;
    margin-bottom: 4px;
    font-size: 11px;
    color: #999;
  }
  .debug {
    font-family: var(--mono);
    font-size: 12.5px;
    color: #222;
  }

  .step {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 36px;
    padding-left: 28px;
  }
  .step .line {
    position: relative;
    width: 1px;
    height: 100%;
    background: #cfd4da;
  }
  .step .line::after {
    content: "";
    position: absolute;
    bottom: 0;
    left: -3px;
    border: 3.5px solid transparent;
    border-top: 5px solid #cfd4da;
    border-bottom: none;
  }
  .step code {
    font-family: var(--mono);
    font-size: 11px;
    color: #8a929b;
  }

  .error,
  .waiting {
    margin: 0 0 8px;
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
    margin: 0 0 10px;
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
    font-family: var(--mono);
  }

  /* The settings forms. */
  .form {
    display: flex;
    flex-direction: column;
    gap: 12px;
    font-size: 12.5px;
    color: #333;
  }
  .form :global(fieldset) {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    border: none;
  }
  .form :global(fieldset:disabled) {
    opacity: 0.45;
  }
  .form :global(legend) {
    margin-bottom: 4px;
    padding: 0;
    font-size: 11px;
    font-weight: 600;
    color: #555;
  }
  .form :global(.checks) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 14px;
  }
  .form :global(.checks label) {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .form :global(.label) {
    color: #777;
  }
  .form :global(.field) {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .form :global(.field span:first-child) {
    color: #777;
  }
  .form :global(input:not([type])) {
    box-sizing: border-box;
    width: 100%;
    padding: 4px 8px;
    border: 1px solid #d9dde2;
    border-radius: 6px;
    background: #fff;
    font: inherit;
  }
  .form :global(input:not([type]):focus) {
    border-color: #2d70b3;
    outline: none;
    box-shadow: 0 0 0 3px rgb(45 112 179 / 0.15);
  }
  .form :global(.mono) {
    font-family: var(--mono);
    font-size: 12px;
  }
  .form :global(.help) {
    margin: 0;
    color: #888;
    font-size: 12px;
  }
  .form :global(.row) {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .form :global(.arrow) {
    color: #aaa;
  }
  .form :global(button) {
    font: inherit;
    cursor: pointer;
  }
  .form :global(.remove) {
    flex: none;
    width: 24px;
    height: 24px;
    border: none;
    border-radius: 5px;
    background: none;
    color: #999;
  }
  .form :global(.remove:hover) {
    background: #eceef1;
    color: #333;
  }
  .form :global(.add),
  .reset {
    align-self: flex-start;
    padding: 3px 10px;
    border: 1px solid #d9dde2;
    border-radius: 6px;
    background: #fff;
    font-size: 12px;
    color: #333;
  }
  .reset:disabled {
    cursor: default;
    opacity: 0.5;
  }
</style>
