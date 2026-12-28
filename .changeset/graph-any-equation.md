---
"@bamboo-math/compute": patch
"@bamboo-math/graph": patch
---

Any equation in x and y can be graphed, solved or not: `x³ + y³ = 3xy`, `y = sin(xy)`, `cos x = x`. `compileRegion` takes an equation and gives its curve as the region's sides. `rowMeaning` gives such a row a `region` with no area.

Graphs no longer lose the solutions that dividing leaves out. `xy = 0` is both axes, where it was only y = 0 with a hole in it, and `xy² + y = 1` has no hole at (0, 1).
