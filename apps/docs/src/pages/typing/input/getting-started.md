# Getting Started

Install the `@mathblocks/input` package from npm:

:::code-group

```bash [npm]
npm i @mathblocks/input
```

```bash [pnpm]
pnpm add @mathblocks/input
```

```bash [yarn]
yarn add @mathblocks/input
```

```bash [bun]
bun add @mathblocks/input
```

:::

## Create a Math Input

:::code-group

```html [Vanilla]
<span id="math-input"></span>

<script type="module">
  import { createInput } from "@mathblocks/input/dom";
  createInput("#math-input");
</script>
```

```tsx [React]
import { MathInput } from "@mathblocks/input-react";

export default function App() {
  return <MathInput />;
}
```

```svelte [Svelte]
<script lang="ts">
  import { MathInput } from "@mathblocks/input-svelte";
</script>

<MathInput />
```

:::

By default, this input looks and feels like a plain `<input type="text" />`, but it allows you to type math. You can press "/" to make a fraction, type "sqrt" or "matrix", and so on.
