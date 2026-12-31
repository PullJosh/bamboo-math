---
"@bamboo-math/compute": patch
---

`compileSet` now lists numbers exactly at the ends of the range, so `x² = 4` in `[-2, 2]` gives −2 and 2. An interval that only touches an end is listed too, with `from` and `to` the same.
