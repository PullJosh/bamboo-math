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
    /**
     * The math to show, as a strand: an array of characters and structures such
     * as fractions. It can be the `value` of a `MathInput`. You can also make
     * one from LaTeX, with `latex().read("\\frac{1}{2}").result` from
     * `@bamboo-math/latex`, or from simple text, with `chars("2x+1")` from
     * `@bamboo-math/strands`.
     */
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
  Shows math that can't be edited, such as a question or a worked solution, as a
  Svelte component. It looks just like the math in a `MathInput`, in the size and
  color of the text around it.

  It works with server rendering, in SvelteKit or with `render` from
  `svelte/server`, and the page needs no JavaScript to show it. Import
  `@bamboo-math/input/dom/defaults.css` once in your app, as for an input. If you
  give it `plugins` that have stylesheets of their own, import those too.

  Screen readers read the math aloud in words, and copying it copies it as plain
  text, such as `(x+1)/2`.

  Only `value` is required. The other props are the options of `renderStatic` from
  `@bamboo-math/input`, which makes the HTML. Without Svelte, call that function
  yourself.

  ```svelte
  <script lang="ts">
    import { MathStatic } from "@bamboo-math/input-svelte";
    import "@bamboo-math/input/dom/defaults.css";
    import { latex } from "@bamboo-math/latex";

    // It's empty if the LaTeX can't be read.
    const area = latex().read("\\pi r^2").result ?? [];
  </script>

  <p>The area is <MathStatic value={area} />.</p>
  ```
-->
{@html html}
