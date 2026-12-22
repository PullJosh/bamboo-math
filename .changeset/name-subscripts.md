---
"@bamboo-math/input": patch
---

A letter in a name's subscript, such as the `x` in `v_max`, is no longer colored as the parameter `x`, or marked as a match when the caret is at another `x`. Names with different subscripts, such as `v_1` and `v_2`, no longer match each other at the caret either. For a name the structs context lists in `indexed`, the subscript is still an index: a variable in it counts, and `a_1` matches `a_2`.
