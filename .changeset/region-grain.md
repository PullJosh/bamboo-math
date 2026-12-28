---
"@bamboo-math/compute": patch
---

`compileRegion`'s sampler can say which way a boundary's lines go where they're too close together to see, and how evenly they're spaced, so that they can be drawn as waves in the right direction. Pass it `{ long, past }` after the step for a sample with a `grain`.
