# @bamboo-math/graph

## 0.2.0

### Minor Changes

- 8ef32aa: A new package for graphs. `graphImage` makes a finished image of equations, inequalities, functions and points, on the plane or a number line, as an SVG with alt text that says what it shows. `svgToPng`, from `@bamboo-math/graph/png`, makes that a PNG in Node. `rowMeaning` says what a row of a graphing calculator draws, for an app that draws graphs itself.

### Patch Changes

- dbbbf01: Graph equations and inequalities that can't be solved, such as `sin(x² + y²) = cos(xy)`, as filled where their lines are too close together to see, in place of a pattern that changed with the zoom. Many that took too long to draw no longer do. `compileRegion` gives these places as `areas` and leaves them out of `sides`, and `compileEquationKeyPoints` marks nothing there. Images of such graphs change, and their alt text says what's filled. Equations with a division by a variable, such as `sin(xy) = y/x + x`, no longer fail to graph with "Denominator is zero".
- 0a8ede5: Graph curves that go back and forth faster than a graph can show, such as `y = cos(2^x)`, as the filled area they cover, in place of a pattern that changed with the zoom. `compileCurve` gives these stretches as `bands` and leaves them out of `pieces`, and `compileRegion` gives the bands of a region's boundary. Images of such graphs change, and their alt text says what's filled.
- 3aa68ff: Add `compileEquationKeyPoints`, for where the curve of an equation that can't be solved, such as `x³ + y³ = 3xy`, crosses the axes and turns. The alt text of such a graph gives those places more exactly.
- d79a662: Any equation in x and y can be graphed, solved or not: `x³ + y³ = 3xy`, `y = sin(xy)`, `cos x = x`. `compileRegion` takes an equation and gives its curve as the region's sides. `rowMeaning` gives such a row a `region` with no area.

  Graphs no longer lose the solutions that dividing leaves out. `xy = 0` is both axes, where it was only y = 0 with a hole in it, and `xy² + y = 1` has no hole at (0, 1).

- f5849a8: Any equation in x, y and z can be graphed in 3D, solved or not: `x³ + y³ + z³ = 3xyz + z`, `cos x + cos y + cos z = 0`. `compileSolid` takes an equation and gives its surface as the solid's one side. `rowMeaning` gives such a row a `solid` with `surface: true`.

  `xyz = 0` is all three planes, where solving it gave only z = 0.

- c175ce1: Piecewise functions are graphed with no line across a jump: a closed dot marks the end that's part of the function and an open circle the end that isn't, in curves, regions and number lines. Surfaces from `compileSurface` are torn along a jump. A corner between two cases is always one of the points `compileCurve` gives, so it's never cut off.

  Alt text says where a curve runs level, and where it turns at a hole.

- c175ce1: A point where the side of a region ends is a closed dot only if it's in the region. `y < √x` now has an open circle at `(0, 0)`, where it had a closed dot.
- 5be82b6: Conditions that could be graphed in one, two or three dimensions but not the others now can be in each.

  - `compileSet`, new, lists what a set has on a stretch of the number line, solved or not. Number lines draw `cos x = x` and `sin x > 0`, and lists of numbers.
  - `compileRegion` draws the lines and points `≠` leaves out, as for `sin(xy) ≠ 0`, the points where equations meet, as for `x = y = 2`, and `≤` that only holds where it's equal, as for `x² + y² ≤ 0`.
  - `compileSolid` takes equations in chains, as `z = x < 3` and `x = y = z`. Its samples have new `sheets`, `lines` and `points` for what has no volume.
  - Equations that hold all over some area, as `x = x` and `|x| = x` do, are filled. `rowMeaning` says so when a row is never true, as `x = x + 1`.

- 1e83d64: `solveFor` and `solveSet` solve equations with one power of the variable, however high, by taking a root: `x³ + y³ = 1` gives `y = ∛(−x³ + 1)`, and `(xy)³ = 1` gives `y = 1/x`. Graphs can now draw them. `solveSet` gives only the real roots of `x³ = 8`, where it gave the complex ones too.
- Updated dependencies [ded97de]
- Updated dependencies [64ca0ea]
- Updated dependencies [89c5210]
- Updated dependencies [fbcff32]
- Updated dependencies [82e2d51]
- Updated dependencies [82e2d51]
- Updated dependencies [5e3f016]
- Updated dependencies [467a22b]
- Updated dependencies [33429e8]
- Updated dependencies [dbbbf01]
- Updated dependencies [0a8ede5]
- Updated dependencies [82e2d51]
- Updated dependencies [82e2d51]
- Updated dependencies [08953e3]
- Updated dependencies [de41f64]
- Updated dependencies [6ae85ba]
- Updated dependencies [3aa68ff]
- Updated dependencies [6848e45]
- Updated dependencies [e77a998]
- Updated dependencies [2c665e5]
- Updated dependencies [f46225e]
- Updated dependencies [d79a662]
- Updated dependencies [f5849a8]
- Updated dependencies [c175ce1]
- Updated dependencies [f0fcb59]
- Updated dependencies [5d45891]
- Updated dependencies [4dffcfa]
- Updated dependencies [eba84df]
- Updated dependencies [39ae2d1]
- Updated dependencies [0bf53f2]
- Updated dependencies [2198ef2]
- Updated dependencies [08bfd17]
- Updated dependencies [3b03980]
- Updated dependencies [fc0a7f6]
- Updated dependencies [9a17e80]
- Updated dependencies [5246d65]
- Updated dependencies [5246d65]
- Updated dependencies [4da1d7d]
- Updated dependencies [5f827db]
- Updated dependencies [a0b114f]
- Updated dependencies [5f5e742]
- Updated dependencies [c175ce1]
- Updated dependencies [7142a4f]
- Updated dependencies [dd3dce2]
- Updated dependencies [1e83d64]
- Updated dependencies [5be82b6]
- Updated dependencies [52d6da1]
- Updated dependencies [1e83d64]
- Updated dependencies [d79a662]
- Updated dependencies [b1f9be3]
- Updated dependencies [d1be2fa]
- Updated dependencies [6bd6351]
- Updated dependencies [d790470]
- Updated dependencies [7348d0f]
- Updated dependencies [6e97002]
  - @bamboo-math/input@0.2.0
  - @bamboo-math/strands@0.2.0
  - @bamboo-math/compute@0.2.0
  - @bamboo-math/plain-text@0.2.0
  - @bamboo-math/structs@0.2.0
