---
"@bamboo-math/compute": patch
---

Add `domain`, which solves an expression's restrictions together into the one set where it has a real value: `√(3/x)` gives `(0, ∞)`. It returns a problem instead when that can't be found, as for `tan x` or a parameter without a value.
