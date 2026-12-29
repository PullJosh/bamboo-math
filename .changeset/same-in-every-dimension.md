---
"@bamboo-math/compute": patch
"@bamboo-math/graph": patch
---

Conditions that could be graphed in one, two or three dimensions but not the others now can be in each.

- `compileSet`, new, lists what a set has on a stretch of the number line, solved or not. Number lines draw `cos x = x` and `sin x > 0`, and lists of numbers.
- `compileRegion` draws the lines and points `≠` leaves out, as for `sin(xy) ≠ 0`, the points where equations meet, as for `x = y = 2`, and `≤` that only holds where it's equal, as for `x² + y² ≤ 0`.
- `compileSolid` takes equations in chains, as `z = x < 3` and `x = y = z`. Its samples have new `sheets`, `lines` and `points` for what has no volume.
- Equations that hold all over some area, as `x = x` and `|x| = x` do, are filled. `rowMeaning` says so when a row is never true, as `x = x + 1`.
