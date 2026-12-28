---
"@bamboo-math/compute": patch
---

`compileCurve` and `specialPoints` no longer find a hole where a fourth or higher root comes to an end, as in `y = ⁴√(16 − x⁴)` at `x = 2`.
