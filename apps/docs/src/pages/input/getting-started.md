# Getting Started

Install the `@math-libraries/input` package from npm:

:::code-group

```bash [npm]
npm i @math-libraries/input
```

```bash [pnpm]
pnpm add @math-libraries/input
```

```bash [yarn]
yarn add @math-libraries/input
```

```bash [bun]
bun add @math-libraries/input
```

:::

## Create a Math Input

:::code-group{syncKey="framework"}

```html [Vanilla]
<span id="math-input"></span>

<script type="module">
  import { createInput } from "@math-libraries/input/dom";
  import "@math-libraries/input/dom/defaults.css";

  createInput("#math-input");
</script>
```

```tsx twoslash [React]
import { MathInput } from "@math-libraries/input-react";
import "@math-libraries/input/dom/defaults.css";

export default function App() {
  return <MathInput />;
}
```

```svelte [Svelte]
<script lang="ts">
  import { MathInput } from "@math-libraries/input-svelte";
  import "@math-libraries/input/dom/defaults.css";
</script>

<MathInput />
```

:::

By default, this input looks and feels like a plain `<input type="text" />`, but it allows you to type math. You can press "/" to make a fraction, type "sqrt" or "matrix", and so on.
