# Getting Started

Install the `@math-libraries/type` package from npm:

:::code-group

```bash [npm]
npm i @math-libraries/type
```

```bash [pnpm]
pnpm add @math-libraries/type
```

```bash [yarn]
yarn add @math-libraries/type
```

```bash [bun]
bun add @math-libraries/type
```

:::

## Create a Math Input

:::code-group{syncKey="framework"}

```html [Vanilla]
<span id="math-type"></span>

<script type="module">
  import { createInput } from "@math-libraries/type/dom";
  import "@math-libraries/type/dom/defaults.css";

  createInput("#math-type");
</script>
```

```tsx [React]
import { MathInput } from "@math-libraries/type-react";
import "@math-libraries/type/dom/defaults.css";

export default function App() {
  return <MathInput />;
}
```

```svelte [Svelte]
<script lang="ts">
  import { MathInput } from "@math-libraries/type-svelte";
  import "@math-libraries/type/dom/defaults.css";
</script>

<MathInput />
```

:::

By default, this input looks and feels like a plain `<input type="text" />`, but it allows you to type math. You can press "/" to make a fraction, type "sqrt" or "matrix", and so on.
