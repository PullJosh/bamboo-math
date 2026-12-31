---
"@bamboo-math/braille": minor
"@bamboo-math/input": patch
---

`@bamboo-math/nemeth` and `@bamboo-math/ueb` are now part of `@bamboo-math/braille`, and won't be released on their own again. Every export keeps its name, so change only where you import it from: `import { nemeth, ueb } from "@bamboo-math/braille"`. Bundlers leave out whichever format you don't use.
