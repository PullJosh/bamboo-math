---
"@bamboo-math/compute": patch
---

`findLimit` no longer says that a quotient oscillates when only the quotient of its derivatives does. The limit of `(x + sin x)/x` at `∞` is now estimated as 1.
