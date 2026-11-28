# Defaults

All of the built-in plugins are bundled together in a single preset called `defaults`. You can use this preset to quickly enable all of the built-in plugins.

## Defaults are automatically applied

```ts twoslash
import { createInput } from "@math-libraries/input/dom";
import "@math-libraries/input/dom/defaults.css";

// The defaults() preset is automatically applied
createInput("#math-input");
```

## Defaults can be configured

You can disable or customize any of the built-in plugins by passing an options object to the `defaults` preset. You can also extend the input with additional plugins.

:::code-group{syncKey="framework"}

```ts twoslash [Vanilla]
// @filename: my-custom-plugin.ts
import { definePlugin } from "@math-libraries/input";
export const myCustomPlugin = definePlugin("my-custom-plugin", () => ({}));
// @filename: index.ts
// ---cut---
import { createInput } from "@math-libraries/input/dom";
import { defaultKeyMap, defaults } from "@math-libraries/input";
import { myCustomPlugin } from "./my-custom-plugin";
import "@math-libraries/input/dom/defaults.css";

createInput("#math-input", {
  plugins: [
    defaults({
      // Disable a default plugin
      fractions: false,

      // Configure a default plugin
      typing: { keyMap: { ...defaultKeyMap, "/": "÷" } },
    }),
    myCustomPlugin(), // Extend with additional plugins
  ],
});
```

```tsx twoslash [React]
// @filename: my-custom-plugin.ts
import { definePlugin } from "@math-libraries/input";
export const myCustomPlugin = definePlugin("my-custom-plugin", () => ({}));
// @filename: index.tsx
// ---cut---
import { MathInput } from "@math-libraries/input-react";
import { defaultKeyMap, defaults } from "@math-libraries/input";
import { myCustomPlugin } from "./my-custom-plugin";
import "@math-libraries/input/dom/defaults.css";

// ---cut-start---
// prettier-ignore
// ---cut-end---
<MathInput
  plugins={[
    defaults({
      // Disable a default plugin
      fractions: false,

      // Configure a default plugin
      typing: { keyMap: { ...defaultKeyMap, "/": "÷" } },
    }),
    myCustomPlugin(), // Extend with additional plugins
  ]}
/>
```

```svelte [Svelte]
<script lang="ts">
  import { MathInput } from "@math-libraries/input-svelte";
  import { defaultKeyMap, defaults } from "@math-libraries/input";
  import { myCustomPlugin } from "./my-custom-plugin";
  import "@math-libraries/input/dom/defaults.css";
</script>

<MathInput
  plugins={[
    defaults({
      // Disable a default plugin
      fractions: false,

      // Configure a default plugin
      typing: { keyMap: { ...defaultKeyMap, "/": "÷" } },
    }),
    myCustomPlugin(), // Extend with additional plugins
  ]}
/>
```

:::

## Defaults can be replaced

Using `defaults` is equivalent to manually adding all of the built-in plugins as shown below. If you are making major changes to the default behavior, it might be easiest to replace the call to `defaults` with the following list of individual plugins instead.

:::code-group{syncKey="framework"}

```ts twoslash [Vanilla]
import { createInput } from "@math-libraries/input/dom";
import {
  typing,
  editing,
  screenReader,
  fractions,
  scripts,
  radicals,
  sums,
  integrals,
  limits,
  matrices,
  systems,
  piecewiseFunctions,
  greek,
  symbols,
} from "@math-libraries/input";
// ---cut---
import "@math-libraries/input/dom/base.css";
import "@math-libraries/input/dom/fractions.css";
import "@math-libraries/input/dom/scripts.css";
import "@math-libraries/input/dom/radicals.css";
import "@math-libraries/input/dom/sums.css";
import "@math-libraries/input/dom/integrals.css";
import "@math-libraries/input/dom/limits.css";
import "@math-libraries/input/dom/matrices.css";
import "@math-libraries/input/dom/systems.css";
import "@math-libraries/input/dom/piecewise-functions.css";

createInput("#math-input", {
  plugins: [
    typing(),
    editing(),
    screenReader(),
    fractions(),
    scripts(),
    radicals(),
    sums(),
    integrals(),
    limits(),
    matrices(),
    systems(),
    piecewiseFunctions(),
    greek(),
    symbols(),
  ],
});
```

```tsx twoslash [React]
import { MathInput } from "@math-libraries/input-react";
import {
  typing,
  editing,
  screenReader,
  fractions,
  scripts,
  radicals,
  sums,
  integrals,
  limits,
  matrices,
  systems,
  piecewiseFunctions,
  greek,
  symbols,
} from "@math-libraries/input";
// ---cut---
import "@math-libraries/input/dom/base.css";
import "@math-libraries/input/dom/fractions.css";
import "@math-libraries/input/dom/scripts.css";
import "@math-libraries/input/dom/radicals.css";
import "@math-libraries/input/dom/sums.css";
import "@math-libraries/input/dom/integrals.css";
import "@math-libraries/input/dom/limits.css";
import "@math-libraries/input/dom/matrices.css";
import "@math-libraries/input/dom/systems.css";
import "@math-libraries/input/dom/piecewise-functions.css";

// ---cut-start---
// prettier-ignore
// ---cut-end---
<MathInput
  plugins={[
    typing(),
    editing(),
    screenReader(),
    fractions(),
    scripts(),
    radicals(),
    sums(),
    integrals(),
    limits(),
    matrices(),
    systems(),
    piecewiseFunctions(),
    greek(),
    symbols(),
  ]}
/>
```

```svelte [Svelte]
<script>
  import "@math-libraries/input/dom/base.css";
  import "@math-libraries/input/dom/fractions.css";
  import "@math-libraries/input/dom/scripts.css";
  import "@math-libraries/input/dom/radicals.css";
  import "@math-libraries/input/dom/sums.css";
  import "@math-libraries/input/dom/integrals.css";
  import "@math-libraries/input/dom/limits.css";
  import "@math-libraries/input/dom/matrices.css";
  import "@math-libraries/input/dom/systems.css";
  import "@math-libraries/input/dom/piecewise-functions.css";
</script>

<MathInput
  plugins={[
    typing(),
    editing(),
    screenReader(),
    fractions(),
    scripts(),
    radicals(),
    sums(),
    integrals(),
    limits(),
    matrices(),
    systems(),
    piecewiseFunctions(),
    greek(),
    symbols(),
  ]}
/>
```

:::
