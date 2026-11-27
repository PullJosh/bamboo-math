<script lang="ts">
  // LaTeX typeset with KaTeX, to compare what was written with how it reads.
  // LaTeX KaTeX can't typeset shows its error in place.
  import katex from "katex";
  import "katex/dist/katex.min.css";

  let { latex }: { latex: string } = $props();

  const html = $derived(
    katex.renderToString(latex, {
      displayMode: true,
      throwOnError: false,
      strict: "ignore",
    }),
  );
</script>

{#if latex.trim() !== ""}
  <div class="latex-preview scrolls">
    <!-- eslint-disable-next-line svelte/no-at-html-tags -- KaTeX's own escaped output -->
    {@html html}
  </div>
{/if}

<style>
  .latex-preview {
    overflow-x: auto;
    padding: 2px 0;
    color: #1d2329;
  }
  .latex-preview :global(.katex-display) {
    margin: 0;
    text-align: left;
  }
  .latex-preview :global(.katex-display > .katex) {
    text-align: left;
  }
</style>
