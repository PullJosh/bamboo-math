# Editing

By [default](../defaults/), the input ships with the following editing plugins enabled:

- [Typing](#typing)
- [Editing](#editing-1)
- [Screen Reader](#screen-reader)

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

```ts twoslash [Vanilla]
import { createInput } from "@math-libraries/input/dom";
// ---cut---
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

```tsx twoslash [React]
import { MathInput } from "@math-libraries/input-react";
// ---cut---
import { defaultKeyMap, typing } from "@math-libraries/input";

// ---cut-start---
// prettier-ignore
// ---cut-end---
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

```ts twoslash
import { defaultKeyMap, typing } from "@math-libraries/input";
```

:::code-group{syncKey="framework"}

```ts twoslash [Vanilla]
import { createInput } from "@math-libraries/input/dom";
import { typing } from "@math-libraries/input";
// ---cut---
createInput("#math-input", {
  plugins: [typing()],
});
```

```tsx twoslash [React]
import { MathInput } from "@math-libraries/input-react";
import { typing } from "@math-libraries/input";
// prettier-ignore
// ---cut---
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
| Insert row/col in arrays       | `,`, `;`, `enter`                         |
| Delete                         | `backspace`, `delete`                     |

### Usage

The `editing` plugin is included in the `defaults` preset. It can also be used independently:

```ts twoslash
import { editing } from "@math-libraries/input";
```

:::code-group{syncKey="framework"}

```ts twoslash [Vanilla]
import { createInput } from "@math-libraries/input/dom";
import { editing } from "@math-libraries/input";
// ---cut---
createInput("#math-input", {
  plugins: [editing()],
});
```

```tsx twoslash [React]
import { MathInput } from "@math-libraries/input-react";
import { editing } from "@math-libraries/input";
// prettier-ignore
// ---cut---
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

```ts twoslash
import { screenReader } from "@math-libraries/input";
```

:::code-group{syncKey="framework"}

```ts twoslash [Vanilla]
import { createInput } from "@math-libraries/input/dom";
import { screenReader } from "@math-libraries/input";
// ---cut---
createInput("#math-input", {
  plugins: [screenReader()],
});
```

```tsx twoslash [React]
import { MathInput } from "@math-libraries/input-react";
import { screenReader } from "@math-libraries/input";
// prettier-ignore
// ---cut---
<MathInput plugins={[screenReader()]} />
```

```svelte [Svelte]
<MathInput plugins={[screenReader()]} />
```

:::
