---
"@bamboo-math/compute": patch
---

Add `compileSurface`, which samples a surface such as `z = 1/(x − y)` as triangles for a 3D graph, as `compileCurve` samples a curve. The triangles are cut exactly where the surface stops or breaks, so `√(1 − x² − y²)` ends in a clean rim and nothing joins the two sides of a pole. The lines it stops and breaks along are given too. Pass `where` to draw only the part of a surface over some region, as for `compileCurve`.
