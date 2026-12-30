<script module lang="ts">
  import type { Node } from "@bamboo-math/structs";

  /** A row of the calculator to put in an image. */
  export interface ImageRow {
    /** Its place in the list, counting from 1. */
    readonly number: number;
    readonly node: Node;
    readonly text: string;
    readonly color: string;
  }
</script>

<script lang="ts">
  // Makes an image of the graph to put in a document: a preview, the few
  // things worth changing, and ways to take the image away.
  import { graphColors, type GraphImage } from "@bamboo-math/graph";
  import { onDestroy, onMount } from "svelte";
  import { imageDrawer } from "../image/draw";
  import { pngOf } from "../image/png";
  import { saveSettings, savedSettings, sizes } from "../image/settings";
  import { writeImageQuery } from "../image/url";
  import { tidyView, type PlaneView } from "../image/window";

  interface Props {
    rows: readonly ImageRow[];
    /** Rows that aren't finished, by their places in the list. */
    unfinished: readonly number[];
    /** The part of the plane the graph shows. */
    view: PlaneView;
    dimension: 1 | 2;
    onclose: () => void;
  }

  const { rows, unfinished, view, dimension, onclose }: Props = $props();
  const id = $props.id();

  let dialog: HTMLDialogElement | undefined = $state();
  onMount(() => dialog!.showModal());

  const settings = $state(savedSettings());
  $effect(() => saveSettings($state.snapshot(settings)));

  // The editor is made anew each time it's opened, so these start from the
  // graph as it was then.
  // svelte-ignore state_referenced_locally
  const start = tidyView(view);
  const axes = $state({
    x: { from: start.x[0], to: start.x[1], step: "" },
    y: { from: start.y[0], to: start.y[1], step: "" },
  });
  let equations = $state(false);
  /** Alt text of the user's own, once they've changed what was written. */
  let ownAlt: string | undefined = $state();

  const look = $derived({
    dimension,
    x: [axes.x.from, axes.x.to] as const,
    y: [axes.y.from, axes.y.to] as const,
    ...(axes.x.step.trim() && { xStep: axes.x.step }),
    ...(axes.y.step.trim() && { yStep: axes.y.step }),
    width: sizes[settings.size],
    grid: settings.grid,
    numbers: settings.numbers,
    ...(!settings.names && { axisNames: false as const }),
    color: settings.color,
    altEquations: equations,
  });
  const request = $derived({
    options: {
      ...look,
      rows: rows.map(({ node, color }) => ({ math: node, color })),
    },
    query: writeImageQuery(
      {
        ...look,
        rows: rows.map(({ text, color }) => ({ math: text, color })),
      },
      graphColors.map(({ value }) => value),
    ),
  });

  const drawer = imageDrawer();
  onDestroy(() => drawer.close());

  /** The last image drawn, which stays while a mistake is put right. */
  let image: GraphImage | undefined = $state.raw();
  /** Done once the image asked for last is drawn, or can't be. */
  let drawing: Promise<void> = Promise.resolve();
  let linked = $state(false);
  let error: string | undefined = $state();
  /** What came of the last thing done with the image. */
  let status = $state("");
  $effect(() => {
    const asked = request;
    // What was done was to the image as it was before.
    status = "";
    drawing = drawer.draw(asked).then((reply) => {
      if (!reply || asked !== request) return;
      if ("error" in reply) {
        error = reply.error;
        return;
      }
      ({ image, linked } = reply);
      error = undefined;
    });
  });
  const preview = $derived(
    image && `data:image/svg+xml,${encodeURIComponent(image.svg)}`,
  );
  const alt = $derived(ownAlt ?? image?.alt ?? "");
  /** The axis a mistake is about, to show it there. */
  const wrongAxis = $derived(/^The ([xy])-axis/.exec(error ?? "")?.[1]);
  const link = $derived(`${location.origin}/v1/graph.png?${request.query}`);
  const missing = $derived([
    ...unfinished.map((number) => `Expression ${number} isn't finished.`),
    ...(image?.problems ?? []).map(
      ({ row, message }) => `Expression ${rows[row]!.number}: ${message}`,
    ),
  ]);

  /** Does something with the image, and says how it went. */
  async function act(done: string, action: () => Promise<void>) {
    status = "";
    try {
      await action();
      status = done;
    } catch {
      status = "That didn't work. Your browser may not allow it.";
    }
  }

  /**
   * The image as it's been asked for. A click can come before a change just
   * made is drawn.
   */
  async function latest(): Promise<GraphImage> {
    let waited;
    do await (waited = drawing);
    while (waited !== drawing);
    if (!image || error !== undefined) throw new Error("There's no image.");
    return image;
  }

  /**
   * Copies what's made from the latest image. It's a promise that's copied,
   * since Safari lets a click copy only if it does so at once.
   */
  const copy = (
    type: "text/plain" | "image/png",
    made: (image: GraphImage) => string | Promise<Blob>,
  ) => {
    const blob = latest().then(async (drawn) => {
      const content = await made(drawn);
      return typeof content === "string"
        ? new Blob([content], { type })
        : content;
    });
    return navigator.clipboard.write([new ClipboardItem({ [type]: blob })]);
  };

  function download(blob: Blob, name: string) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    // Once the browser has had time to start reading it.
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }
  async function downloadPng() {
    download(await pngOf(await latest(), 3), "graph.png");
  }
  async function downloadSvg() {
    let { svg } = await latest();
    if (ownAlt !== undefined) {
      const options = { ...request.options, alt: ownAlt };
      const reply = await drawer.draw({ ...request, options });
      if (!reply || "error" in reply) throw new Error("It wasn't drawn.");
      ({ svg } = reply.image);
    }
    download(new Blob([svg], { type: "image/svg+xml" }), "graph.svg");
  }

  const escaped = (text: string) =>
    text
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const htmlOf = ({ width, height }: GraphImage) =>
    `<img src="${escaped(link)}" alt="${escaped(alt)}" width="${width}" height="${height}">`;
  /**
   * An SVG, since Markdown can't say how big to show an image: a PNG with
   * enough pixels to be sharp would be shown too big.
   */
  const markdownOf = () => {
    const text = alt
      .trim()
      .replace(/\s+/g, " ")
      .replace(/[\\[\]*_`<&$|~]/g, "\\$&");
    return `![${text}](${location.origin}/v1/graph.svg?${request.query})`;
  };
</script>

{#snippet axis(name: "x" | "y")}
  {@const wrong = wrongAxis === name}
  <fieldset class="axis">
    <legend>{name}-axis</legend>
    {#each [["from", "From"], ["to", "To"], ["step", "Step"]] as const as [part, label] (part)}
      <label>
        {label}
        <input
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          placeholder={part === "step" ? "Auto" : undefined}
          aria-invalid={wrong}
          aria-describedby={wrong ? `${id}-error` : undefined}
          bind:value={axes[name][part]}
        />
      </label>
    {/each}
  </fieldset>
{/snippet}

<dialog bind:this={dialog} aria-labelledby="{id}-title" {onclose}>
  <header>
    <h1 id="{id}-title">Make an image</h1>
    <button
      class="close"
      aria-label="Close"
      title="Close"
      onclick={() => dialog!.close()}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="m4 4 8 8M12 4l-8 8" />
      </svg>
    </button>
  </header>
  <div class="content">
    <div class="shown">
      <div class="preview" class:stale={error !== undefined}>
        {#if image}
          <img src={preview} {alt} width={image.width} height={image.height} />
        {/if}
      </div>
      <div class="notes" role="status">
        {#if rows.length === 0 && unfinished.length === 0}
          <p>There are no expressions, so this is an empty graph.</p>
        {/if}
        {#if missing.length > 0}
          <p>Not everything is in the image:</p>
          <ul>
            {#each missing as text (text)}<li>{text}</li>{/each}
          </ul>
        {/if}
      </div>
    </div>
    <div class="settings">
      {@render axis("x")}
      {#if dimension === 2}{@render axis("y")}{/if}
      <p class="error" id="{id}-error" role="alert">{error ?? ""}</p>
      <fieldset>
        <legend>Size</legend>
        {#each Object.keys(sizes) as (keyof typeof sizes)[] as size (size)}
          <label class="choice">
            <input
              type="radio"
              name="{id}-size"
              value={size}
              bind:group={settings.size}
            />
            {size[0]!.toUpperCase() + size.slice(1)}
          </label>
        {/each}
      </fieldset>
      <fieldset>
        <legend>Color</legend>
        {#each [[true, "Color"], [false, "Black and white"]] as const as [value, label] (label)}
          <label class="choice">
            <input
              type="radio"
              name="{id}-color"
              {value}
              bind:group={settings.color}
            />
            {label}
          </label>
        {/each}
      </fieldset>
      <fieldset>
        <legend>Show</legend>
        {#if dimension === 2}
          <label class="choice">
            <input type="checkbox" bind:checked={settings.grid} />
            Grid lines
          </label>
        {/if}
        <label class="choice">
          <input type="checkbox" bind:checked={settings.numbers} />
          Axis numbers
        </label>
        <label class="choice">
          <input type="checkbox" bind:checked={settings.names} />
          Axis names
        </label>
      </fieldset>
      <div class="alt">
        <label for="{id}-alt">Alt text</label>
        <p id="{id}-alt-hint">
          Describes the image to people who can't see it.
        </p>
        <textarea
          id="{id}-alt"
          rows="5"
          aria-describedby="{id}-alt-hint"
          value={alt}
          oninput={(event) => (ownAlt = event.currentTarget.value)}></textarea>
        {#if ownAlt === undefined}
          <label class="choice">
            <input type="checkbox" bind:checked={equations} />
            Include the equations
          </label>
        {/if}
        <div class="row">
          <button
            disabled={!alt}
            onclick={() =>
              act("Copied the alt text.", () => copy("text/plain", () => alt))}
          >
            Copy alt text
          </button>
          {#if ownAlt !== undefined}
            <button onclick={() => (ownAlt = undefined)}>
              Undo my changes
            </button>
          {/if}
        </div>
      </div>
    </div>
  </div>
  <footer>
    <p class="status" role="status">
      {#if status}
        {status}
      {:else if image && !linked}
        {image.problems.length > 0
          ? "A link needs every expression to be in the image."
          : "This graph can't be put in a link."}
      {/if}
    </p>
    <div class="row">
      <button
        disabled={!image || error !== undefined || !linked}
        onclick={() =>
          act("Copied the link.", () => copy("text/plain", () => link))}
      >
        Copy link
      </button>
      <button
        disabled={!image || error !== undefined || !linked}
        onclick={() =>
          act("Copied the HTML.", () => copy("text/plain", htmlOf))}
      >
        Copy HTML
      </button>
      <button
        disabled={!image || error !== undefined || !linked}
        onclick={() =>
          act("Copied the Markdown.", () => copy("text/plain", markdownOf))}
      >
        Copy Markdown
      </button>
      <button
        disabled={!image || error !== undefined}
        onclick={() => act("Downloaded graph.svg.", downloadSvg)}
      >
        Download SVG
      </button>
      <button
        disabled={!image || error !== undefined}
        onclick={() => act("Downloaded graph.png.", downloadPng)}
      >
        Download PNG
      </button>
      <button
        class="main"
        disabled={!image || error !== undefined}
        onclick={() =>
          act("Copied the image.", () =>
            copy("image/png", (made) => pngOf(made, 2)),
          )}
      >
        Copy image
      </button>
    </div>
  </footer>
</dialog>

<style>
  dialog {
    box-sizing: border-box;
    width: min(60rem, 100vw - 2rem);
    max-width: none;
    max-height: calc(100dvh - 2rem);
    padding: 0;
    border: none;
    border-radius: 0.75rem;
    background: light-dark(#fff, #2e2e2e);
    box-shadow: 0 1rem 3rem rgba(0, 0, 0, 0.3);
    font-size: 0.9rem;
    color: light-dark(#222, #e8e8e8);
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
  }
  dialog:modal {
    overscroll-behavior: contain;
  }
  dialog::backdrop {
    overflow: hidden;
    overscroll-behavior: contain;
    background: rgba(0, 0, 0, 0.45);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.6rem 0.75rem 0.6rem 1.25rem;
    border-bottom: 1px solid light-dark(#e3e3e3, #505050);
  }
  h1 {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 600;
  }
  .content {
    display: grid;
    flex: 1;
    grid-template-columns: 1fr 19rem;
    min-height: 0;
  }
  .shown {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
    padding: 1.25rem;
    overflow-y: auto;
    background: light-dark(#f1f1f1, #232323);
  }
  .preview {
    display: grid;
    flex: 1;
    place-content: safe center;
    min-height: 12rem;
  }
  .preview img {
    max-width: 100%;
    height: auto;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.2);
  }
  .preview.stale img {
    opacity: 0.4;
  }
  .notes p,
  .notes ul {
    margin: 0;
  }
  .notes ul {
    padding-inline-start: 1.25rem;
  }
  .settings {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    padding: 1.25rem;
    overflow-y: auto;
  }
  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }
  legend,
  .alt > label:first-child {
    padding: 0;
    margin-bottom: 0.35rem;
    font-weight: 600;
  }
  .axis {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
  }
  .axis label {
    display: grid;
    gap: 0.2rem;
    font-size: 0.8rem;
    color: light-dark(#555, #d4d4d4);
  }
  input[type="text"],
  textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 0.35rem 0.5rem;
    border: 1px solid light-dark(#8a8a8a, #949494);
    border-radius: 0.375rem;
    background: light-dark(#fff, #2e2e2e);
    font: inherit;
    font-size: 0.9rem;
    color: light-dark(#222, #e8e8e8);
  }
  input[type="text"]::placeholder {
    color: light-dark(#6b6b6b, #b0b0b0);
  }
  textarea {
    resize: vertical;
    line-height: 1.4;
  }
  input[aria-invalid="true"] {
    border-color: light-dark(#b3261e, #ff9a91);
  }
  .error {
    margin: 0;
    color: light-dark(#b3261e, #ff9a91);
  }
  .error:empty {
    /* Kept on the page, so what's put in it is announced. */
    margin-top: -1rem;
  }
  .choice {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 1.5rem;
    cursor: pointer;
  }
  .choice input {
    margin: 0;
    accent-color: light-dark(#2d70b3, #5a9fe0);
  }
  .alt {
    display: grid;
    gap: 0.5rem;
  }
  .alt > label:first-child {
    margin: 0;
  }
  .alt p {
    margin: -0.35rem 0 0;
    font-size: 0.8rem;
    color: light-dark(#555, #d4d4d4);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 0.5rem 1rem;
    padding: 0.75rem 1.25rem;
    border-top: 1px solid light-dark(#e3e3e3, #505050);
  }
  .status {
    flex: 1;
    min-width: 10rem;
    margin: 0;
    color: light-dark(#444, #e4e4e4);
  }
  button {
    padding: 0.45rem 0.8rem;
    border: 1px solid light-dark(#8a8a8a, #949494);
    border-radius: 0.5rem;
    background: light-dark(#fff, #2e2e2e);
    font: inherit;
    color: light-dark(#222, #e8e8e8);
    cursor: pointer;
  }
  button:hover:enabled {
    background: light-dark(#f1f1f1, #424242);
  }
  button:active:enabled {
    background: light-dark(#e2e2e2, #525252);
  }
  button:disabled {
    border-color: light-dark(#ddd, #505050);
    color: light-dark(#888, #b4b4b4);
    cursor: default;
  }
  .main {
    border-color: #2d70b3;
    background: #2d70b3;
    color: #fff;
  }
  .main:hover:enabled {
    background: #255f98;
  }
  .main:active:enabled {
    background: #1d4d7c;
  }
  .main:disabled {
    background: light-dark(#eee, #3a3a3a);
  }
  .close {
    display: grid;
    place-content: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border-color: transparent;
  }
  .close svg {
    width: 1rem;
    height: 1rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
  }
  :is(button, input, textarea):focus-visible {
    outline: 2px solid light-dark(#2d70b3, #5a9fe0);
    outline-offset: 2px;
  }
  /* One column, which scrolls as a whole. */
  @media (max-width: 760px) {
    .content {
      display: block;
      overflow-y: auto;
    }
    .shown,
    .settings {
      overflow: visible;
    }
    .status {
      flex-basis: 100%;
    }
    .status:empty {
      display: none;
    }
  }
</style>
