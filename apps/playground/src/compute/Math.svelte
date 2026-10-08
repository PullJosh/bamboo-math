<script lang="ts">
  import type { Node } from "@math-libraries/structs";
  import katex from "katex";
  import "katex/dist/katex.min.css";
  import { toLatex, type LatexHighlight } from "./latex.js";

  let {
    node,
    highlights = [],
    display = true,
  }: {
    node: Node;
    highlights?: readonly LatexHighlight[];
    display?: boolean;
  } = $props();

  const html = $derived(
    katex.renderToString(toLatex(node, { highlights }), {
      displayMode: display,
      throwOnError: false,
      // Highlights are \htmlClass and \htmlStyle, which KaTeX only renders
      // when trusted.
      trust: (context) =>
        context.command === "\\htmlClass" || context.command === "\\htmlStyle",
      strict: "ignore",
    }),
  );
</script>

{#if display}
  <div class="latex">{@html html}</div>
{:else}
  <span class="inline-math">{@html html}</span>
{/if}
