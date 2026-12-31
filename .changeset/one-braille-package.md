---
"@bamboo-math/braille": minor
"@bamboo-math/input": patch
---

`@bamboo-math/nemeth` and `@bamboo-math/ueb` are now part of `@bamboo-math/braille`, and won't be released on their own again. Change where you import from: `import { nemeth, ueb } from "@bamboo-math/braille"`. Every export keeps its name except the type `Level`, which is now `NemethLevel`. Bundlers leave out whichever format you don't use.
