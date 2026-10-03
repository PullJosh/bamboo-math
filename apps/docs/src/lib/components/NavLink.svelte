<script lang="ts">
  import { page } from "$app/state";
  import type { Snippet } from "svelte";

  let { href, children }: { href: string; children: Snippet } = $props();

  let current = $derived(page.url.pathname === href);
</script>

<a
  {href}
  class={{ "text-red-500": current }}
  aria-current={current ? "page" : undefined}
>
  {@render children()}
</a>
