# Bead Types

By [default](../defaults/), the input ships with the following bead type plugins enabled:

- [Fractions](#fractions)
- [Scripts](#scripts)
- [Radicals](#radicals)
- [Sums](#sums)
- [Integrals](#integrals)
- [Limits](#limits)
- [Matrices](#matrices)
- [Systems](#systems)
- [Piecewise Functions](#piecewise-functions)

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

```ts twoslash [Vanilla]
import { createInput } from "@math-libraries/input/dom";
import { defaults } from "@math-libraries/input";
// ---cut---
createInput("#math-input", {
  plugins: [
    defaults({
      fractions: {
        numeratorRule: (strand, gap) => {
          return Math.max(0, gap - 1); // Always move the one previous bead into the numerator
        },
      },
    }),
  ],
});
```

```tsx twoslash [React]
import { MathInput } from "@math-libraries/input-react";
import { defaults } from "@math-libraries/input";
// prettier-ignore
// ---cut---
<MathInput
  plugins={[
    defaults({
      fractions: {
        numeratorRule: (strand, gap) => {
          return Math.max(0, gap - 1); // Always move the one previous bead into the numerator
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
          return Math.max(0, gap - 1); // Always move the one previous bead into the numerator
        },
      },
    }),
  ]}
/>
```

:::

### Usage

The `fractions` plugin is included in the `defaults` preset. It can also be used independently:

```ts twoslash
import { fractions } from "@math-libraries/input";
import "@math-libraries/input/dom/fractions.css";
```

:::code-group{syncKey="framework"}

```ts twoslash [Vanilla]
import { createInput } from "@math-libraries/input/dom";
import { fractions } from "@math-libraries/input";
// ---cut---
createInput("#math-input", {
  plugins: [
    fractions({
      slashKey: true, // Turn on/off the "/" key handler
      numeratorRule: (strand, gap) => gap, // Decide which content goes into the numerator when pressing "/"
    }),
  ],
});
```

```tsx twoslash [React]
import { MathInput } from "@math-libraries/input-react";
import { fractions } from "@math-libraries/input";
// prettier-ignore
// ---cut---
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

### Examples

:::code-group

```ts twoslash [1/2]
import { createInput } from "@math-libraries/input/dom";
const input = createInput("#math-input");
// ---cut---
import { bead, char, fraction } from "@math-libraries/input";

input.value = [
  bead(
    fraction,
    {},
    {
      numerator: [bead(char, { value: "1" })],
      denominator: [bead(char, { value: "2" })],
    },
  ),
];
```

```ts twoslash [(x+1)/2]
import { createInput } from "@math-libraries/input/dom";
const input = createInput("#math-input");
// ---cut---
import { bead, char, fraction } from "@math-libraries/input";

input.value = [
  bead(
    fraction,
    {},
    {
      numerator: [
        bead(char, { value: "x" }),
        bead(char, { value: "+" }),
        bead(char, { value: "1" }),
      ],
      denominator: [bead(char, { value: "2" })],
    },
  ),
];
```

:::

## Scripts

The `scripts` plugin defines a single bead type called `subsup` that handles both superscripts and subscripts. It also registers key handlers for the `^` and `_` keys for typing superscripts and subscripts, respectively.

The `subsup` bead has two slots, `"sub"` and `"sup"`, so it can contain both a subscript and superscript at the same time (for representing cases like $x_i^2$). More often, it contains just one or the other, for representing cases like $x^2$ or $x_i$.

When read by a screen reader, superscripts of 2 or 3 are read as "squared" or "cubed", respectively. In all other cases, the screen reader announces a level indicator such as "superscript", "super superscript", or "baseline" following the conventions established by MathSpeak.

### Usage

The `scripts` plugin is included in the `defaults` preset. It can also be used independently:

```ts twoslash
import { scripts } from "@math-libraries/input";
import "@math-libraries/input/dom/scripts.css";
```

:::code-group{syncKey="framework"}

```ts twoslash [Vanilla]
import { createInput } from "@math-libraries/input/dom";
import { scripts } from "@math-libraries/input";
// ---cut---
createInput("#math-input", {
  plugins: [scripts()],
});
```

```tsx twoslash [React]
import { MathInput } from "@math-libraries/input-react";
import { scripts } from "@math-libraries/input";
// prettier-ignore
// ---cut---
<MathInput plugins={[scripts()]} />
```

```svelte [Svelte]
<MathInput plugins={[scripts()]} />
```

:::

### Examples

:::code-group

```ts twoslash [x²]
import { createInput } from "@math-libraries/input/dom";
const input = createInput("#math-input");
// ---cut---
import { bead, char, subsup } from "@math-libraries/input";

input.value = [
  bead(char, { value: "x" }),
  bead(subsup, {}, { sup: [bead(char, { value: "2" })] }),
];
```

```ts twoslash [xᵢ]
import { createInput } from "@math-libraries/input/dom";
const input = createInput("#math-input");
// ---cut---
import { bead, char, subsup } from "@math-libraries/input";

input.value = [
  bead(char, { value: "x" }),
  bead(subsup, {}, { sub: [bead(char, { value: "i" })] }),
];
```

```ts twoslash [xᵢ²]
import { createInput } from "@math-libraries/input/dom";
const input = createInput("#math-input");
// ---cut---
import { bead, char, subsup } from "@math-libraries/input";

input.value = [
  bead(char, { value: "x" }),
  bead(
    subsup,
    {},
    {
      sub: [bead(char, { value: "i" })],
      sup: [bead(char, { value: "2" })],
    },
  ),
];
```

:::

## Radicals

The `radicals` plugin defines a single bead type called `radical` that represents roots (square roots, cube roots, etc.)

The radical bead has two slots:

- `index` (optional): The index of the radical (e.g., 2 for square root, 3 for cube root). If no index is provided, nothing is rendered and the regular parser will treat it as a square root.
- `radicand`: The content under the radical.

The plugin also registers the following shorthands:

| Shorthand | Result                    |
| --------- | ------------------------- |
| `sqrt`    | $\sqrt{\square}$          |
| `cbrt`    | $\sqrt[3]{\square}$       |
| `root`    | $\sqrt[\square]{\square}$ |

### Usage

The `radicals` plugin is included in the `defaults` preset. It can also be used independently:

```ts twoslash
import { radicals } from "@math-libraries/input";
import "@math-libraries/input/dom/radicals.css";
```

:::code-group{syncKey="framework"}

```ts twoslash [Vanilla]
import { createInput } from "@math-libraries/input/dom";
import { radicals } from "@math-libraries/input";
// ---cut---
createInput("#math-input", {
  plugins: [radicals()],
});
```

```tsx twoslash [React]
import { MathInput } from "@math-libraries/input-react";
import { radicals } from "@math-libraries/input";
// prettier-ignore
// ---cut---
<MathInput plugins={[radicals()]} />
```

```svelte [Svelte]
<MathInput plugins={[radicals()]} />
```

:::

### Examples

:::code-group

```ts twoslash [√x]
import { createInput } from "@math-libraries/input/dom";
const input = createInput("#math-input");
// ---cut---
import { bead, char, radical } from "@math-libraries/input";

input.value = [bead(radical, {}, { radicand: [bead(char, { value: "x" })] })];
```

```ts twoslash [∛x]
import { createInput } from "@math-libraries/input/dom";
const input = createInput("#math-input");
// ---cut---
import { bead, char, radical } from "@math-libraries/input";

input.value = [
  bead(
    radical,
    {},
    {
      index: [bead(char, { value: "3" })],
      radicand: [bead(char, { value: "x" })],
    },
  ),
];
```

:::

## Sums

## Integrals

## Limits

## Matrices

## Systems

## Piecewise Functions
