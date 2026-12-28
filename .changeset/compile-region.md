---
"@bamboo-math/compute": patch
---

Add `compileRegion`, which samples the region of the plane where a condition in two variables holds, such as `y < x²`, for a graph. It gives triangles that fill the region and the lines along its sides, each marked as part of the region (`≤`) or not (`<`). Boundaries are solved for when they can be, and found between samples when they can't, so `sin(xy) > 0` works too.
