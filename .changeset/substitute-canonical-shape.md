---
"@bamboo-math/structs": patch
---

`substitute` and `substituteAll` give the same shape the builders do: putting 2 in for `n` in `x − n` gives `x − 2`, equal to `subtract("x", 2)`, where it used to leave a minus on the number 2.
