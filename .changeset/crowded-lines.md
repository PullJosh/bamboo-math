---
"@bamboo-math/compute": patch
"@bamboo-math/graph": patch
---

Graph equations and inequalities that can't be solved, such as `sin(x² + y²) = cos(xy)`, as filled where their lines are too close together to see, in place of a pattern that changed with the zoom. Many that took too long to draw no longer do. `compileRegion` gives these places as `areas` and leaves them out of `sides`, and `compileEquationKeyPoints` marks nothing there. Images of such graphs change, and their alt text says what's filled. Equations with a division by a variable, such as `sin(xy) = y/x + x`, no longer fail to graph with "Denominator is zero".
