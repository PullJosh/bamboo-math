<script lang="ts">
  import type { Node } from "@math-libraries/structs";
  import katex from "katex";
  import "katex/dist/katex.min.css";
  import { toLatex } from "./latex.js";

  let { node }: { node: Node } = $props();

  const html = $derived(
    katex.renderToString(toLatex(node), {
      displayMode: true,
      throwOnError: false,
      strict: "ignore",
    }),
  );
</script>

<div class="latex">{@html html}</div>
