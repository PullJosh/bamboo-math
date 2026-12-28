---
"@bamboo-math/compute": patch
"@bamboo-math/graph": patch
---

`solveFor` and `solveSet` solve equations with one power of the variable, however high, by taking a root: `x³ + y³ = 1` gives `y = ∛(−x³ + 1)`, and `(xy)³ = 1` gives `y = 1/x`. Graphs can now draw them. `solveSet` gives only the real roots of `x³ = 8`, where it gave the complex ones too.
