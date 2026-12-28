---
"@bamboo-math/compute": patch
---

`compileSurface` no longer leaves holes where the value a surface nears depends on the direction, as `x/y`, `x/y²` and `x/|y|` do at the origin. It also gives the `points` and `lines` of a surface that stand apart from the rest of it, such as the single point of `√(−x² − y²)` and the circle of `√(−(x² + y² − 1)²)`.
