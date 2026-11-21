# Built-in Plugins

## Defaults Preset

All of the built-in plugins are bundled together in a single preset called `defaults`. You can use this preset to quickly enable all of the built-in plugins.

### Defaults are automatically applied

```ts
import { createInput } from "@math-libraries/input/dom";
import "@math-libraries/input/dom/defaults.css";

// The defaults() preset is automatically applied
createInput("#math-input");
```

### Defaults can be configured

You can disable or customize any of the built-in plugins by passing an options object to the `defaults` preset. You can also extend the input with additional plugins.

:::code-group{syncKey="framework"}

```ts [Vanilla]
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

```tsx [React]
import { MathInput } from "@math-libraries/input-react";
import { defaultKeyMap, defaults } from "@math-libraries/input";
import { myCustomPlugin } from "./my-custom-plugin";
import "@math-libraries/input/dom/defaults.css";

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
/>;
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

### Defaults can be replaced

Using `defaults` is equivalent to manually adding all of the built-in plugins as shown below. If you are making major changes to the default behavior, it might be easiest to replace the call to `defaults` with the following list of individual plugins instead.

:::code-group{syncKey="framework"}

```ts [Vanilla]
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

```tsx [React]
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
/>;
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

## Typing

Allows typing characters by pressing keys on the keyboard.

### Key Map

Some keyboard keys should produce math-specific characters when pressed. For example, pressing the `*` key should produce a dot multiplication symbol `⋅` instead of an asterisk. The `typing` plugin defines a default key map that handles these cases.

#### Default Key Map

The `defaultKeyMap` exported by `@math-libraries/input` defines the following mappings.

| Key | Inserted Character         |
| --- | -------------------------- |
| `*` | `⋅` (Dot Operator, U+22C5) |
| `-` | `−` (Minus Sign, U+2212)   |

#### Custom Key Map

The plugin accepts a `keyMap` option that allows you to customize the character that is created when a key is pressed. You can replace or extend the `defaultKeyMap` with your own key mappings.

:::code-group{syncKey="framework"}

```ts [Vanilla]
import { defaultKeyMap, typing } from "@math-libraries/input";

createInput("#math-input", {
  plugins: [
    typing({
      keyMap: {
        ...defaultKeyMap,
        "/": "÷",
      },
    }),
  ],
});
```

```tsx [React]
import { defaultKeyMap, typing } from "@math-libraries/input";

<MathInput
  plugins={[
    typing({
      keyMap: {
        ...defaultKeyMap,
        "/": "÷",
      },
    }),
  ]}
/>;
```

```svelte [Svelte]
<script>
  import { defaultKeyMap, typing } from "@math-libraries/input";
</script>

<MathInput
  plugins={[
    typing({
      keyMap: {
        ...defaultKeyMap,
        "/": "÷",
      },
    }),
  ]}
/>
```

:::

### Usage

The `typing` plugin is included in the `defaults` preset. It can also be used independently:

```ts
import { defaultKeyMap, typing } from "@math-libraries/input";
```

:::code-group{syncKey="framework"}

```ts [Vanilla]
createInput("#math-input", {
  plugins: [typing()],
});
```

```tsx [React]
<MathInput plugins={[typing()]} />
```

```svelte [Svelte]
<MathInput plugins={[typing()]} />
```

:::

## Editing

Defines key handlers for editing operations.

| Operation                      | Binding                                   |
| ------------------------------ | ----------------------------------------- |
| Move cursor/selection          | `arrow keys`, `home`/`end`                |
| Move cursor/selection by chunk | `ctrl+arrow keys`, `alt+arrow keys` (mac) |
| Undo/redo                      | `mod+z`, `mod+shift+z` or `mod+y`         |
| Select all                     | `mod+a`                                   |
| Clipboard                      | `mod+c`, `mod+x`, `mod+v`                 |
| Tab key navigation             | `tab`, `shift+tab`                        |
| Insert row/col in arrays       | `,`, `;`, `enter`                         |
| Delete                         | `backspace`, `delete`                     |

### Usage

The `editing` plugin is included in the `defaults` preset. It can also be used independently:

```ts
import { editing } from "@math-libraries/input";
```

:::code-group{syncKey="framework"}

```ts [Vanilla]
createInput("#math-input", {
  plugins: [editing()],
});
```

```tsx [React]
<MathInput plugins={[editing()]} />
```

```svelte [Svelte]
<MathInput plugins={[editing()]} />
```

:::

## Screen Reader

Defines key handlers for screen reader operations.

| Operation       | Description                                                                   | Binding                                         |
| --------------- | ----------------------------------------------------------------------------- | ----------------------------------------------- |
| Read All        | Reads the full contents of the input                                          | `alt+shift+r`, `option+shift+r` (mac)           |
| Where Am I?     | Reads a description of where the caret is                                     | `alt+shift+w`, `option+shift+w` (mac)           |
| Read Slot       | Reads the slot the caret is in                                                | `alt+shift+c`, `option+shift+c` (mac)           |
| Read Selection  | Reads the selection (or says "nothing selected")                              | `alt+shift+e`, `option+shift+e` (mac)           |
| Cycle Verbosity | Changes the verbosity user preference (between verbose, brief, or superbrief) | `alt+shift+v`, `option+shift+v` (mac)           |
| Show Help       | Opens the help screen                                                         | `ctrl+/`, `alt+shift+h`, `option+shift+h` (mac) |

### Usage

The `screenReader` plugin is included in the `defaults` preset. It can also be used independently:

```ts
import { screenReader } from "@math-libraries/input";
```

:::code-group{syncKey="framework"}

```ts [Vanilla]
createInput("#math-input", {
  plugins: [screenReader()],
});
```

```tsx [React]
<MathInput plugins={[screenReader()]} />
```

```svelte [Svelte]
<MathInput plugins={[screenReader()]} />
```

:::

## Fractions

Defines the fraction bead and registers a key handler to create a fraction when the `/` key is pressed.

### Fraction Bead

The fraction bead has two slots, `numerator` and `denominator`.

### Slash (`/`) Key Handler

When the `/` key is pressed, a new fraction bead is created at the cursor. In some cases, existing input content is moved into the numerator.

- If some content is selected, it is moved into the numerator of the new fraction.
- If content before the cursor matches the `numeratorRule` in the plugin options, it is moved into the numerator of the new fraction.

The default numerator rule grabs content after the last operator, and it respects parentheses. For example:

- If the input contains `1 + 2` and the cursor is at the end, pressing `/` will create a fraction with `2` in the numerator.
- If the input contains `1 + (2 + 3)` and the cursor is at the end, pressing `/` will create a fraction with `(2 + 3)` in the numerator.

The numerator rule can be customized by passing a `numeratorRule` option to the plugin:

:::code-group{syncKey="framework"}

```ts [Vanilla]
createInput("#math-input", {
  plugins: [
    defaults({
      fractions: {
        numeratorRule: (strand, gap) => {
          return gap - 1; // Always move the one previous bead into the numerator
        },
      },
    }),
  ],
});
```

```tsx [React]
<MathInput
  plugins={[
    defaults({
      fractions: {
        numeratorRule: (strand, gap) => {
          return gap - 1; // Always move the one previous bead into the numerator
        },
      },
    }),
  ]}
/>
```

```svelte [Svelte]
<MathInput
  plugins={[
    defaults({
      fractions: {
        numeratorRule: (strand, gap) => {
          return gap - 1; // Always move the one previous bead into the numerator
        },
      },
    }),
  ]}
/>
```

:::

### Usage

The `fractions` plugin is included in the `defaults` preset. It can also be used independently:

```ts
import { fractions } from "@math-libraries/input";
import "@math-libraries/input/dom/fractions.css";
```

:::code-group{syncKey="framework"}

```ts [Vanilla]
createInput("#math-input", {
  plugins: [
    fractions({
      slashKey: true, // Turn on/off the "/" key handler
      numeratorRule: (strand, gap) => gap, // Decide which content goes into the numerator when pressing "/"
    }),
  ],
});
```

```tsx [React]
<MathInput
  plugins={[
    fractions({
      slashKey: true, // Turn on/off the "/" key handler
      numeratorRule: (strand, gap) => gap, // Decide which content goes into the numerator when pressing "/"
    }),
  ]}
/>
```

```svelte [Svelte]
<MathInput
  plugins={[
    fractions({
      slashKey: true, // Turn on/off the "/" key handler
      numeratorRule: (strand, gap) => gap, // Decide which content goes into the numerator when pressing "/"
    }),
  ]}
/>
```

:::

## Scripts

The scripts plugin defines a single bead type called `subsup` that handles both superscripts and subscripts. It also registers key handlers for the `^` and `_` keys for typing superscripts and subscripts, respectively.

The `subsup` bead has two slots, `"sub"` and `"sup"`, so it can contain both a subscript and superscript at the same time (for representing cases like $x_i^2$). More often, it contains just one or the other, for representing cases like $x^2$ or $x_i$.

When read by a screen reader, superscripts of 2 or 3 are read as "squared" or "cubed", respectively.

## Radicals

## Sums

## Integrals

## Limits

## Matrices

## Systems

## Piecewise Functions

## Greek

## Symbols
