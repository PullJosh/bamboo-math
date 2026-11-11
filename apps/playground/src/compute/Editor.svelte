<script lang="ts">
  // The compute editor: an input and code, run as they're written with every
  // export of structs and compute in scope, and the result shown as a card
  // shows it. Code runs in a worker, so code that never finishes is stopped
  // after a moment rather than freezing the page.
  import { onDestroy, onMount } from "svelte";
  import { pageHref } from "../packages.js";
  import { sections } from "./examples.js";
  import {
    draftIn,
    editorHref,
    saveDraft,
    savedDraft,
    type Draft,
  } from "./editor.js";
  import Result from "./Result.svelte";
  import { names } from "./run.js";
  import type { RunReply, RunRequest } from "./runner.worker.js";
  import { isNode, type Shown } from "./values.js";

  /** How long code may run before it's stopped. */
  const timeLimit = 2000;
  /** How long typing must pause before the code runs again. */
  const pause = 150;

  const first = sections[0]!.examples[0]!;
  let draft: Draft = $state(
    draftIn(location.search) ??
      savedDraft() ?? { input: first.input, code: first.code },
  );

  let reply: RunReply | undefined = $state();
  let running = $state(false);
  let stopped: Shown | undefined = $state();
  let copied = $state(false);

  let worker: Worker | undefined;
  let nextId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let typing: ReturnType<typeof setTimeout> | undefined;

  const startWorker = () => {
    worker = new Worker(new URL("./runner.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<RunReply>) => {
      // Only the latest run's result is shown.
      if (data.id !== nextId) return;
      clearTimeout(timer);
      reply = data;
      stopped = undefined;
      running = false;
    };
  };

  /** Runs the draft as it is now, stopping the run before it if needed. */
  const runDraft = () => {
    if (!worker) return;
    const request: RunRequest = { id: ++nextId, ...$state.snapshot(draft) };
    clearTimeout(timer);
    running = true;
    worker.postMessage(request);
    timer = setTimeout(() => {
      // A worker can't be interrupted, only replaced.
      worker?.terminate();
      startWorker();
      running = false;
      reply = undefined;
      stopped = {
        ok: false,
        error: {
          name: "Stopped",
          message: `This ran for more than ${timeLimit / 1000} seconds, so it was stopped. It may never finish.`,
        },
      };
    }, timeLimit);
  };

  onMount(() => {
    startWorker();
    runDraft();
  });
  onDestroy(() => {
    clearTimeout(timer);
    clearTimeout(typing);
    worker?.terminate();
  });

  /** Keeps the draft in the address and storage, and runs it after a pause. */
  const changed = () => {
    history.replaceState(null, "", editorHref(draft));
    saveDraft($state.snapshot(draft));
    copied = false;
    clearTimeout(typing);
    typing = setTimeout(runDraft, pause);
  };

  /** Tab inserts two spaces, as a code editor's does, instead of leaving. */
  const indent = (event: KeyboardEvent, field: keyof Draft) => {
    if (event.key !== "Tab" || event.shiftKey || event.metaKey) return;
    event.preventDefault();
    const area = event.currentTarget as HTMLTextAreaElement;
    const { selectionStart: start, selectionEnd: end, value } = area;
    draft[field] = `${value.slice(0, start)}  ${value.slice(end)}`;
    queueMicrotask(() => area.setSelectionRange(start + 2, start + 2));
    changed();
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(location.href);
    copied = true;
  };

  const rows = (text: string) => Math.max(2, text.split("\n").length);

  /** The input as a node, to draw beside the code's result. */
  const input = $derived(
    reply?.output && reply.input?.ok && isNode(reply.input.value)
      ? reply.input.value
      : undefined,
  );
  /** What to show: the code's result, else the input's, else nothing yet. */
  const shown: Shown | undefined = $derived(
    stopped ?? reply?.output ?? reply?.input,
  );
</script>

<div class="editor-page">
  <section class="editor-panel">
    <p class="editor-intro">
      Every export of structs and compute is in scope. The input is built first,
      and is <code>input</code> in the code. A single expression is its own
      result; write <code>return</code> to give one from several lines.
      <a href={pageHref("compute", "examples")}>Browse the examples</a> and open any
      of them here.
    </p>

    <label class="editor-field">
      <span class="code-label">Input</span>
      <textarea
        bind:value={draft.input}
        oninput={changed}
        onkeydown={(event) => indent(event, "input")}
        rows={rows(draft.input)}
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        placeholder={`divide(power("x", 2), "x")`}></textarea>
    </label>

    <label class="editor-field">
      <span class="code-label">Code</span>
      <textarea
        bind:value={draft.code}
        oninput={changed}
        onkeydown={(event) => indent(event, "code")}
        rows={rows(draft.code)}
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        placeholder="cancel(input)"></textarea>
    </label>

    <div class="editor-actions">
      <button type="button" onclick={copyLink}>
        {copied ? "Link copied" : "Copy link"}
      </button>
      <details class="editor-names">
        <summary>In scope ({names.length} names)</summary>
        <p>{names.join(", ")}</p>
      </details>
    </div>
  </section>

  <section class="card editor-result" aria-live="polite">
    <div class="card-head">
      <h3>Result</h3>
      {#if running}<span class="hint">Running…</span>{/if}
    </div>
    {#if shown}
      <Result {input} outcome={shown} />
    {:else if !running}
      <p class="hint">Write some code to see what it gives.</p>
    {/if}
  </section>
</div>

<style>
  .editor-page {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 16px;
    padding: 16px 24px;
    align-items: start;
  }

  .editor-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  .editor-intro {
    margin: 0;
    color: var(--muted);
    max-width: 70ch;
  }

  .editor-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .editor-field textarea {
    width: 100%;
    box-sizing: border-box;
    resize: vertical;
    padding: 8px 10px;
    border-radius: 6px;
    font:
      13.5px / 1.45 ui-monospace,
      SFMono-Regular,
      Menlo,
      monospace;
    color: var(--text);
    background: color-mix(in srgb, var(--accent) 10%, var(--panel));
    border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--line));
    tab-size: 2;
    /* Grows with what's written, wrapped lines too, where browsers can. */
    field-sizing: content;
    min-height: 3.5em;
  }

  .editor-field textarea:focus {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .editor-actions {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .editor-actions button {
    font: inherit;
    font-size: 12.5px;
    padding: 4px 10px;
    border-radius: 6px;
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--text);
    cursor: pointer;
  }

  .editor-names {
    flex: 1;
    min-width: 0;
    font-size: 12px;
    color: var(--muted);
  }

  .editor-names summary {
    cursor: pointer;
  }

  .editor-names p {
    margin: 6px 0 0;
    font-family: ui-monospace, monospace;
    overflow-wrap: anywhere;
  }

  .editor-result {
    position: sticky;
    top: 16px;
  }

  @media (max-width: 860px) {
    .editor-page {
      grid-template-columns: minmax(0, 1fr);
      padding: 12px 16px;
    }

    .editor-result {
      position: static;
    }
  }
</style>
