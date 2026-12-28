---
"@bamboo-math/compute": patch
---

Add `compileSolid`, which samples the solid where a condition in three variables holds, such as `z > xy`, for a 3D graph. Its triangles enclose the solid with no gaps, even where the box it's sampled in cuts it off, so it can be drawn filled. Nothing has to be solved for. Each relation gives a side of its own, which says whether it's part of the solid (`≤`) or not (`<`).
