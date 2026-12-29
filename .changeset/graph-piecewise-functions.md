---
"@bamboo-math/compute": patch
"@bamboo-math/graph": patch
---

Piecewise functions are graphed with no line across a jump: a closed dot marks the end that's part of the function and an open circle the end that isn't, in curves, regions and number lines. Surfaces from `compileSurface` are torn along a jump. A corner between two cases is always one of the points `compileCurve` gives, so it's never cut off.

Alt text says where a curve runs level, and where it turns at a hole.
