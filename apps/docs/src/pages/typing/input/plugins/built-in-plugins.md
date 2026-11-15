# Built-in Plugins

## Defaults Preset

All of the built-in plugins are bundled together in a single preset called `defaults`. You can use this preset to quickly enable all of the built-in plugins.

### Defaults are automatically applied

```ts
import { createInput } from "@math-libraries/input/dom";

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
createInput("#math-input", {
  plugins: [
    typing(),
    editing(),
    screenReader(),
    numbers(),
    letters(),
    operators(),
    brackets(),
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
<MathInput
  plugins={[
    typing(),
    editing(),
    screenReader(),
    numbers(),
    letters(),
    operators(),
    brackets(),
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
<MathInput
  plugins={[
    typing(),
    editing(),
    screenReader(),
    numbers(),
    letters(),
    operators(),
    brackets(),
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

```ts
import { defaultKeyMap, typing } from "@math-libraries/input";
```

The plugin accepts a `keyMap` option that allows you to customize the character that is created when a key is pressed. You can replace or extend the `defaultKeyMap` with your own key mappings.

:::code-group{syncKey="framework"}

```ts [Vanilla]
createInput("#math-input", {
  plugins: [typing({ keyMap: { ...defaultKeyMap, "/": "÷" } })],
});
```

```tsx [React]
<MathInput plugins={[typing({ keyMap: { ...defaultKeyMap, "/": "÷" } })]} />
```

```svelte [Svelte]
<MathInput plugins={[typing({ keyMap: { ...defaultKeyMap, "/": "÷" } })]} />
```

:::

### Default Key Map

The `defaultKeyMap` exported by `@math-libraries/input` defines the following mappings.

| Key Pressed    | Character Created        |
| -------------- | ------------------------ |
| `*` (asterisk) | `⋅` (dot multiplication) |
| `-` (dash)     | `−` (subtraction symbol) |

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

## Numbers

Defines parselets and run readers for parsing and reading numbers, including integers, decimals, and fractions/mixed numbers.

### Parselets

The numbers plugin registers number-parsing parselets that are defined in `@math-libraries/strands`.

| Name         | Description                                                             | Example                                        |
| ------------ | ----------------------------------------------------------------------- | ---------------------------------------------- |
| Decimal      | Parses decimal numbers into `decimal` structs                           | Parses "3.14" into `decimal(3.14)`             |
| Integer      | Parses integer numbers into `integer` structs                           | Parses "5" into `integer(5)`                   |
| Mixed Number | Combines integers followed by plain fractions into mixed number structs | Combines $1 \frac{2}{3}$ into `mixed(1, 2, 3)` |

### Run readers

These run readers help screen readers read typed numbers naturally, as opposed to reading each digit individually.

| Name         | Description                                      | Example                                                            |
| ------------ | ------------------------------------------------ | ------------------------------------------------------------------ |
| Mixed Number | Reads fractions & mixed numbers                  | Reads $2 \frac{1}{3}$ as "two and one third"                       |
| Number       | Reads a number                                   | Reads 123 as "one hundred twenty-three" instead of "one two three" |
| Negative     | Reads a minus sign as negative where appropriate | Reads -2 as "negative two" instead of "minus two"                  |

### Usage

```ts
import { numbers } from "@math-libraries/input";
```

:::code-group{syncKey="framework"}

```ts [Vanilla]
createInput("#math-input", {
  plugins: [numbers()],
});
```

```tsx [React]
<MathInput plugins={[numbers()]} />
```

```svelte [Svelte]
<MathInput plugins={[numbers()]} />
```

:::

## Letters

## Operators

## Brackets

## Fractions

## Scripts

## Radicals

## Sums

## Integrals

## Limits

## Matrices

## Systems

## Piecewise Functions

## Greek

## Symbols
