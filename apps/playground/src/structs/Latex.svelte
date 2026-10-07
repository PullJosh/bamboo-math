<script lang="ts">
  import katex from "katex";
  import "katex/dist/katex.min.css";

  let { latex }: { latex: string } = $props();

  const html = $derived(
    katex.renderToString(latex, { displayMode: true, throwOnError: false }),
  );
</script>

<div class="latex">{@html html}</div>
