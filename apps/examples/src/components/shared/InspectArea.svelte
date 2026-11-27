<script lang="ts">
  // A preview whose pieces show their code: hovering a piece fades in a
  // popover with it, and clicking pins the popover so it can be scrolled
  // and its folds opened. Escape or a click elsewhere lets it go.
  import type { Snippet } from "svelte";
  import FoldedCode from "./FoldedCode.svelte";
  import JsonTree from "./JsonTree.svelte";
  import {
    Inspector,
    provideInspector,
    type Inspected,
    type Mark,
  } from "./inspect.svelte";

  let {
    format,
    children,
  }: {
    /** Which code the popover shows. */
    format: "typescript" | "json";
    children: Snippet;
  } = $props();

  const inspector = new Inspector();
  provideInspector(inspector);

  const shown = $derived<Mark | null>(inspector.pinned ?? inspector.hovered);

  // Outline what's hovered and what's pinned.
  $effect(() => {
    const hovered = inspector.hovered?.element;
    hovered?.classList.add("inspect-hover");
    return () => hovered?.classList.remove("inspect-hover");
  });
  $effect(() => {
    const pinned = inspector.pinned?.element;
    pinned?.classList.add("inspect-pinned");
    return () => pinned?.classList.remove("inspect-pinned");
  });

  // Where the popover goes: under the piece, or over it if there's no room.
  let popover = $state<HTMLElement>();
  let place = $state({ left: 0, top: 0 });
  $effect(() => {
    const element = shown?.element;
    if (!element || !popover) return;
    const target = popover;
    let frame = 0;
    const update = () => {
      const box = element.getBoundingClientRect();
      const width = target.offsetWidth;
      const height = target.offsetHeight;
      const gap = 6;
      const below = box.bottom + gap;
      const top =
        below + height <= window.innerHeight || box.top - gap - height < 0
          ? below
          : box.top - gap - height;
      const left = Math.max(
        8,
        Math.min(box.left, window.innerWidth - width - 8),
      );
      place = { left, top };
    };
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    update();
    const resize = new ResizeObserver(later);
    resize.observe(target);
    window.addEventListener("scroll", later, true);
    window.addEventListener("resize", later);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("scroll", later, true);
      window.removeEventListener("resize", later);
    };
  });

  function describe(target: Inspected): string {
    switch (target.kind) {
      case "strand": {
        const n = target.value.length;
        return `strand · ${n} bead${n === 1 ? "" : "s"}`;
      }
      case "bead":
        return `bead · ${target.value.type}`;
      case "struct":
        return `struct · ${target.value.kind}`;
      case "item":
        // A grid's row is an array of slot array items.
        return Array.isArray(target.value)
          ? "row of slot array items"
          : "slot array item";
    }
  }

  const unpin = () => (inspector.pinned = null);
</script>

<svelte:window
  onclick={unpin}
  onkeydown={(event) => {
    if (event.key === "Escape") unpin();
  }}
/>

<div
  class="inspect-area"
  role="presentation"
  onpointerover={() => (inspector.hovered = null)}
  onpointerleave={() => (inspector.hovered = null)}
>
  {@render children()}
</div>

{#if shown}
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div
    class="popover"
    class:pinned={inspector.pinned !== null}
    role="dialog"
    tabindex="-1"
    aria-label="Code for {describe(shown.target)}"
    bind:this={popover}
    style:left="{place.left}px"
    style:top="{place.top}px"
    onclick={(event) => event.stopPropagation()}
  >
    <header>
      <span>{describe(shown.target)}</span>
      {#if inspector.pinned}
        <button type="button" class="close" title="Close" onclick={unpin}
          >×</button
        >
      {:else}
        <span class="hint">click to pin</span>
      {/if}
    </header>
    <div class="code">
      {#key shown.target.value}
        {#if format === "typescript"}
          <FoldedCode target={shown.target} />
        {:else}
          <JsonTree value={shown.target.value} />
        {/if}
      {/key}
    </div>
  </div>
{/if}

<style>
  .inspect-area {
    width: fit-content;
  }
  .inspect-area :global(.inspectable) {
    cursor: pointer;
  }
  .inspect-area :global(.inspect-hover) {
    outline: 1.5px solid rgb(45 112 179 / 0.45);
    outline-offset: 1px;
  }
  .inspect-area :global(.inspect-pinned) {
    outline: 2px solid #2d70b3;
    outline-offset: 1px;
  }
  .popover {
    position: fixed;
    z-index: 50;
    max-width: min(30rem, calc(100vw - 16px));
    max-height: min(22rem, calc(100vh - 16px));
    display: flex;
    flex-direction: column;
    border: 1px solid #dde1e6;
    border-radius: 8px;
    background: #fff;
    box-shadow: 0 6px 24px rgb(20 30 40 / 0.14);
    pointer-events: none;
    animation: fade-in 90ms ease-out;
  }
  .popover.pinned {
    pointer-events: auto;
    border-color: #b7cbe2;
  }
  @keyframes fade-in {
    from {
      opacity: 0;
    }
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 5px 8px 5px 10px;
    border-bottom: 1px solid #eef0f2;
    font-size: 11px;
    color: #6b7480;
  }
  .hint {
    color: #b0b6bd;
  }
  .close {
    padding: 0 4px;
    border: none;
    border-radius: 4px;
    background: none;
    font-size: 14px;
    line-height: 1;
    color: #9aa1a9;
    cursor: pointer;
  }
  .close:hover {
    background: #f1f3f6;
    color: #1d2329;
  }
  .code {
    overflow: auto;
    padding: 8px 12px 10px 14px;
  }
</style>
