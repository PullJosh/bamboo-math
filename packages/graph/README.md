# @bamboo-math/graph

Graphs of math: what an equation or inequality draws, and polished images of it with alt text.

> [!WARNING]
> Experimental. Bamboo is under active development, and every release may break things. Pin an exact version, and read the changelog before upgrading.

```sh
npm install @bamboo-math/graph
```

```ts
import { graphImage } from "@bamboo-math/graph";

const { svg, alt } = graphImage({
  rows: ["y = x^2 - 4x + 3"],
  x: [-3, 7],
  y: [-3, 7],
});
```

Docs: [bamboomath.dev/reference/graph](https://bamboomath.dev/reference/graph)

Part of [Bamboo](https://bamboomath.dev). Source: [tangled.org/pulljosh.com/bamboo-math](https://tangled.org/pulljosh.com/bamboo-math).

The numbers in images are outlines from [STIX Two](https://github.com/stipub/stixfonts), under the [SIL Open Font License](licenses/STIX-Two-OFL.txt).
