---
"@bamboo-math/compute": patch
"@bamboo-math/graph": patch
---

A negative number to a power such as `1 ÷ 3`, or `1/n` where `n` is 3, now has a value everywhere, as it already did for `fraction(1, 3)` and in `evaluateExact`. So `(−8)^(1 ÷ 3)` is −2, and the graph of `x^(1 ÷ 3)` has its left half.
