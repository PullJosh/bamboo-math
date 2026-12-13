<script lang="ts">
  import { formatJson } from "./format-json.js";

  let {
    value,
    label = "JSON",
    open = true,
  }: { value: unknown; label?: string; open?: boolean } = $props();

  const escape = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // Colors keys, strings, and literals. The input is our own formatted JSON.
  const html = $derived(
    escape(formatJson(value)).replace(
      /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\b\d+(?:\.\d+)?\b/g,
      (match, string: string | undefined, colon: string | undefined, word) => {
        if (string && colon)
          return `<span class="j-key">${string}</span>${colon}`;
        if (string) return `<span class="j-string">${string}</span>`;
        if (word) return `<span class="j-literal">${match}</span>`;
        return `<span class="j-number">${match}</span>`;
      },
    ),
  );
</script>

<details class="json" {open}>
  <summary>{label}</summary>
  <pre><code>{@html html}</code></pre>
</details>
