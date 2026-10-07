<script lang="ts">
  let { code, label = "Builder code" }: { code: string; label?: string } =
    $props();
</script>

<div class="code">
  <div class="code-label">{label}</div>
  <pre><code>{code}</code></pre>
</div>
