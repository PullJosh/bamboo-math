---
"@bamboo-math/compute": patch
---

`compileSurface` gives each side of a crease, as `|x|` and `√(x²)` have at 0, vertices and normals of its own, so it's lit as sharp and not smeared across a step. An absolute value's crease is followed exactly, even between samples.
