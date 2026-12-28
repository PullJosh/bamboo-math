---
"@bamboo-math/compute": minor
---

The functions `compileCurve` and `compileKeyPoints` return now take their range by the variable's name, as those of `compileSurface`, `compileRegion` and `compileSolid` do. Write `sample({ x: [-5, 5] }, 0.1)` in place of `sample(-5, 5, 0.1)`.
