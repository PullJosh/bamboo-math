# @bamboo-math/context-menu

An accessible right-click menu for math inputs, as a plugin.

> [!WARNING]
> Experimental. Bamboo is under active development, and every release may break things. Pin an exact version, and read the changelog before upgrading.

```sh
npm install @bamboo-math/context-menu
```

```ts
import { contextMenu } from "@bamboo-math/context-menu";
import "@bamboo-math/context-menu/context-menu.css";
import { defaults } from "@bamboo-math/input";
import { createInput } from "@bamboo-math/input/dom";

createInput("#answer", { plugins: [defaults(), contextMenu()] });
```

Docs: [bamboomath.dev/reference/context-menu](https://bamboomath.dev/reference/context-menu)

Part of [Bamboo](https://bamboomath.dev). Source: [tangled.org/pulljosh.com/bamboo-math](https://tangled.org/pulljosh.com/bamboo-math).
