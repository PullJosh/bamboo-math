---
"@bamboo-math/compute": minor
---

`differentiate` treats every symbol in an equation or inequality besides the variable as dependent when no `dependent` option is given, so `y = x + 2` differentiates to `dy/dx = 1` instead of `0 = 1`. Pass `dependent` to keep parameters constant.
