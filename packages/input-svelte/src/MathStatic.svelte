<script
  lang="ts"
  generics="const Plugins extends PluginList = readonly [ReturnType<typeof defaults>]"
>
  // Static math (#246): a strand drawn by `renderStatic` from
  // `@bamboo-math/input`, which needs no DOM, so it renders on the server
  // and shows with no JavaScript on the page. Its HTML goes in as it is,
  // with no element of the component's own around it.
  import {
    renderStatic,
    type defaults,
    type PluginList,
    type RenderStaticOptions,
  } from "@bamboo-math/input";
  import type { Strand } from "@bamboo-math/strands";

  interface Props extends RenderStaticOptions<Plugins> {
    /** The math to draw. */
    value: Strand;
  }

  let {
    value,
    plugins,
    grammar,
    overrides,
    structsContext,
    font,
    label,
  }: Props = $props();

  const html = $derived(
    renderStatic(value, {
      plugins,
      grammar,
      overrides,
      structsContext,
      font,
      label,
    } as RenderStaticOptions<Plugins>),
  );
</script>

<!--
  @component
  Math that's only shown, drawn as a `MathInput` draws it, in the size and
  color of the text around it. It renders on the server, with SvelteKit or
  `render` from `svelte/server`, and needs no JavaScript on the page to show.

  It's `renderStatic`'s HTML from `@bamboo-math/input`. Load the same
  stylesheets as for an input with the same plugins.

  ```svelte
  <script>
    import { MathStatic } from "@bamboo-math/input-svelte";
    import { chars } from "@bamboo-math/strands";
    import "@bamboo-math/input/dom/defaults.css";

    const area = chars("πr");
  </script>

  <p>The area is <MathStatic value={area} />.</p>
  ```
-->
{@html html}
