# @bamboo-math/compute

## 0.2.0

### Minor Changes

- 82e2d51: The functions `compileCurve` and `compileKeyPoints` return now take their range by the variable's name, as those of `compileSurface`, `compileRegion` and `compileSolid` do. Write `sample({ x: [-5, 5] }, 0.1)` in place of `sample(-5, 5, 0.1)`.
- 6848e45: `differentiate` treats every symbol in an equation or inequality besides the variable as dependent when no `dependent` option is given, so `y = x + 2` differentiates to `dy/dx = 1` instead of `0 = 1`. Pass `dependent` to keep parameters constant.
- 9a17e80: Piecewise functions are read: a brace before a list of cases parses as a `Piecewise`, a new kind of node built with `piecewise([[value, condition], …], otherwise)`. The `otherwise` is optional. Where several cases hold, the first one counts. Code that handles every kind of node needs a case for `piecewise`. The new grammar piece is `piecewiseGrammar`, and `validate` reports a `piecewise` with no cases.

  The last case can be "otherwise": `\text{otherwise}`, `\text{else}` or `\text{elsewhere}` in a LaTeX `cases`, and `otherwise` or `else` in plain text. The `piecewise` bead has a new optional slot for its value, which the input draws and reads aloud. In LaTeX, a comma that ends a case's value is no longer part of it.

  `compute` evaluates piecewise functions: `evaluateExact`, `evaluateFloat` and `compileFloat` give the value of the first case that holds, and none where no case does. A condition with an undefined side, as `1/x > 0` has at `0`, doesn't hold. `holds` can now tell a comparison with infinity, as in `x < ∞`.

  `differentiate`, `findLimit`, `integrate` between bounds, `domain`, `specialPoints`, `compileCurve` and `compileKeyPoints` work on piecewise functions too, by finding where one case gives way to another. So `|x|` written as cases has no derivative at `0`, and the curve of a step is in two pieces, with a dot and a hole at the jump. Where those places can't be solved for, as for `√x > 1`, limits and integrals are `unknown`. An integral without bounds gives no antiderivative.

- 4da1d7d: Products over an index are read, as sums are: `∏_{k=1}^n k` parses as a `Product`, a new kind of node built with `product`. Type `prod` in an input, `\prod` in LaTeX, or `prod` or `∏` in plain text. Code that handles every kind of node needs a case for `product`. The new grammar piece is `productsGrammar` and the new input plugin is `products`; an input with its own list of plugins or stylesheets needs `products.css` too.

  `compute` evaluates sums and products over an index: `evaluateExact`, `evaluateFloat` and `compileFloat` work them out term by term when their bounds are whole numbers with up to 10,000 terms between them. `restrictions`, `findLimit`, `integrate` and derivatives in an expression being evaluated read the terms of one with up to 100.

  A geometric sum to infinity has its exact value: `∑_{n=0}^∞ 1/2ⁿ` is 2, and `∑_{n=0}^∞ xⁿ` has one where −1 < x < 1, which `restrictions` and `domain` give. One whose ratio is too big is reported as `diverges`, a new kind of `EvaluationProblem`, so code that handles every kind needs a case for it. Other sums to infinity have no value yet.

  `differentiate` takes the derivative of a sum over an index term by term.

- 52d6da1: Sums in sigma notation are read: `∑_{n=1}^5 n²` parses as a `Summation`, a new kind of node built with `summation`, where a sum bead used to be `unsupported`. The summand ends before a `+` or `−`, so `∑ n² + n` is `(∑ n²) + n`. The index is bound, so inputs match and color it below the sign and in the summand. Code that handles every kind of node needs a case for `summation`. The new grammar piece is `sumsGrammar`; leave it out with `defaultGrammar({ sums: false })`.

  The variable of a sum or an integral is now a symbol inside it, whatever its letter means outside. In `∑_{i=1}^n i²`, `i` is the index, not the imaginary unit, and `∫ e de` is the integral of the symbol `e`, where the integrand used to be Euler's number.

  `writeStrand` also brackets a limit with a factor after it, as in `(lim x)·y`, which used to read back as the limit of the product.

### Patch Changes

- 82e2d51: Add `compileRegion`, which samples the region of the plane where a condition in two variables holds, such as `y < x²`, for a graph. It gives triangles that fill the region and the lines along its sides, each marked as part of the region (`≤`) or not (`<`). Boundaries are solved for when they can be, and found between samples when they can't, so `sin(xy) > 0` works too.
- 82e2d51: Add `compileSolid`, which samples the solid where a condition in three variables holds, such as `z > xy`, for a 3D graph. Its triangles enclose the solid with no gaps, even where the box it's sampled in cuts it off, so it can be drawn filled. Nothing has to be solved for. Each relation gives a side of its own, which says whether it's part of the solid (`≤`) or not (`<`).
- 5e3f016: Add `compileSurface`, which samples a surface such as `z = 1/(x − y)` as triangles for a 3D graph, as `compileCurve` samples a curve. The triangles are cut exactly where the surface stops or breaks, so `√(1 − x² − y²)` ends in a clean rim and nothing joins the two sides of a pole. The lines it stops and breaks along are given too. Pass `where` to draw only the part of a surface over some region, as for `compileCurve`.
- 467a22b: Add `domain`, which solves an expression's restrictions together into the one set where it has a real value: `√(3/x)` gives `(0, ∞)`. It returns a problem instead when that can't be found, as for `tan x` or a parameter without a value.
- dbbbf01: Graph equations and inequalities that can't be solved, such as `sin(x² + y²) = cos(xy)`, as filled where their lines are too close together to see, in place of a pattern that changed with the zoom. Many that took too long to draw no longer do. `compileRegion` gives these places as `areas` and leaves them out of `sides`, and `compileEquationKeyPoints` marks nothing there. Images of such graphs change, and their alt text says what's filled. Equations with a division by a variable, such as `sin(xy) = y/x + x`, no longer fail to graph with "Denominator is zero".
- 0a8ede5: Graph curves that go back and forth faster than a graph can show, such as `y = cos(2^x)`, as the filled area they cover, in place of a pattern that changed with the zoom. `compileCurve` gives these stretches as `bands` and leaves them out of `pieces`, and `compileRegion` gives the bands of a region's boundary. Images of such graphs change, and their alt text says what's filled.
- 82e2d51: Add `compileDenseSurface` and `compileDenseSolid`, which sample the parts of 3D graphs that are only dense with points, such as `x^x = yz` and `y < x^x` where `x < 0`. A dense surface comes with the exponent at each vertex, which is constant along the whole curves it's made of, and a dense solid as some of its whole sheets, each at an exponent that really gives points. `compileSurface` and `compileSolid` now leave those parts out, even when the grid falls on whole numbers.
- 3aa68ff: Add `compileEquationKeyPoints`, for where the curve of an equation that can't be solved, such as `x³ + y³ = 3xy`, crosses the axes and turns. The alt text of such a graph gives those places more exactly.
- e77a998: Fill the space that surfaces with very fast waves go all through, such as `z = sin(1000xy)` and `sin(1000xyz) = x + y + z`, in place of a pattern that changed with the zoom. `compileSurface`, and `compileSolid` for an equation, give that space as `filled`, by triangles that enclose it, and leave it out of the surface's own triangles. The solid of an inequality such as `z < sin(1000xy)` is filled as far as it goes.
- d79a662: Any equation in x and y can be graphed, solved or not: `x³ + y³ = 3xy`, `y = sin(xy)`, `cos x = x`. `compileRegion` takes an equation and gives its curve as the region's sides. `rowMeaning` gives such a row a `region` with no area.

  Graphs no longer lose the solutions that dividing leaves out. `xy = 0` is both axes, where it was only y = 0 with a hole in it, and `xy² + y = 1` has no hole at (0, 1).

- f5849a8: Any equation in x, y and z can be graphed in 3D, solved or not: `x³ + y³ + z³ = 3xyz + z`, `cos x + cos y + cos z = 0`. `compileSolid` takes an equation and gives its surface as the solid's one side. `rowMeaning` gives such a row a `solid` with `surface: true`.

  `xyz = 0` is all three planes, where solving it gave only z = 0.

- c175ce1: Piecewise functions are graphed with no line across a jump: a closed dot marks the end that's part of the function and an open circle the end that isn't, in curves, regions and number lines. Surfaces from `compileSurface` are torn along a jump. A corner between two cases is always one of the points `compileCurve` gives, so it's never cut off.

  Alt text says where a curve runs level, and where it turns at a hole.

- 4dffcfa: `findLimit` no longer says that a quotient oscillates when only the quotient of its derivatives does. The limit of `(x + sin x)/x` at `∞` is now estimated as 1.
- c175ce1: A point where the side of a region ends is a closed dot only if it's in the region. `y < √x` now has an open circle at `(0, 0)`, where it had a closed dot.
- 7142a4f: `compileRegion`'s sampler can say which way a boundary's lines go where they're too close together to see, and how evenly they're spaced, so that they can be drawn as waves in the right direction. Pass it `{ long, past }` after the step for a sample with a `grain`.
- dd3dce2: The sides `compileRegion` gives a region now start where the region does. The edge of `x² + y² < 9` had a small gap at its left end.
- 1e83d64: `compileCurve` and `specialPoints` no longer find a hole where a fourth or higher root comes to an end, as in `y = ⁴√(16 − x⁴)` at `x = 2`.
- 5be82b6: Conditions that could be graphed in one, two or three dimensions but not the others now can be in each.

  - `compileSet`, new, lists what a set has on a stretch of the number line, solved or not. Number lines draw `cos x = x` and `sin x > 0`, and lists of numbers.
  - `compileRegion` draws the lines and points `≠` leaves out, as for `sin(xy) ≠ 0`, the points where equations meet, as for `x = y = 2`, and `≤` that only holds where it's equal, as for `x² + y² ≤ 0`.
  - `compileSolid` takes equations in chains, as `z = x < 3` and `x = y = z`. Its samples have new `sheets`, `lines` and `points` for what has no volume.
  - Equations that hold all over some area, as `x = x` and `|x| = x` do, are filled. `rowMeaning` says so when a row is never true, as `x = x + 1`.

- 1e83d64: `solveFor` and `solveSet` solve equations with one power of the variable, however high, by taking a root: `x³ + y³ = 1` gives `y = ∛(−x³ + 1)`, and `(xy)³ = 1` gives `y = 1/x`. Graphs can now draw them. `solveSet` gives only the real roots of `x³ = 8`, where it gave the complex ones too.
- d79a662: `solveFor` solves a power of a sum, as in `(x + y)³ = 8`, which gives `y = −x + 2`.
- 6bd6351: `compileSurface` gives each side of a crease, as `|x|` and `√(x²)` have at 0, vertices and normals of its own, so it's lit as sharp and not smeared across a step. An absolute value's crease is followed exactly, even between samples.
- d790470: `compileSurface` no longer leaves holes where the value a surface nears depends on the direction, as `x/y`, `x/y²` and `x/|y|` do at the origin. It also gives the `points` and `lines` of a surface that stand apart from the rest of it, such as the single point of `√(−x² − y²)` and the circle of `√(−(x² + y² − 1)²)`.
- Updated dependencies [9a17e80]
- Updated dependencies [4da1d7d]
- Updated dependencies [52d6da1]
- Updated dependencies [d1be2fa]
  - @bamboo-math/structs@0.2.0

## 0.1.0

### Minor Changes

- First release, for testing. Expect breaking changes in every release.

### Patch Changes

- Updated dependencies
  - @bamboo-math/structs@0.1.0
