# Create an Input

Install the `@bamboo-math/input` package from npm:

:::code-group

```bash [npm]
npm i @bamboo-math/input
```

```bash [pnpm]
pnpm add @bamboo-math/input
```

```bash [yarn]
yarn add @bamboo-math/input
```

```bash [bun]
bun add @bamboo-math/input
```

:::

## Create a Math Input

:::code-group{syncKey="framework"}

```html [Vanilla]
<span id="math-input"></span>

<script type="module">
  import { createInput } from "@bamboo-math/input/dom";
  import "@bamboo-math/input/dom/defaults.css";

  createInput("#math-input");
</script>
```

```tsx twoslash [React]
import { MathInput } from "@bamboo-math/input-react";
import "@bamboo-math/input/dom/defaults.css";

export default function App() {
  return <MathInput />;
}
```

```svelte [Svelte]
<script lang="ts">
  import { MathInput } from "@bamboo-math/input-svelte";
  import "@bamboo-math/input/dom/defaults.css";
</script>

<MathInput />
```

:::

By default, this input looks and feels like a plain `<input type="text" />`, but it allows you to type math. You can press "/" to make a fraction, type "sqrt" or "matrix", and so on.
