# @bamboo-math/latex

## 0.2.0

### Minor Changes

- 5d45891: `@bamboo-math/parse-latex` is now `@bamboo-math/latex`, which writes LaTeX as well as reading it. Replace `parseLatex(text)` with `latex().read(text)`, and `parseLatex(text, { symbols })` with `latex([defaultLatex({ symbols })]).read(text)`. What comes back is the same, except that an issue about a misplaced `\text{if}` or an unfinished `\begin{…}` can cover a different part of the text. `latex().write(strand, { names }).result` writes beads as LaTeX.

  LaTeX can be extended: `defineLatexPiece` makes a piece that reads and writes a bead type of your own, and `defaultLatex({ fractions: false })` leaves out a built-in one.

- 9a17e80: Piecewise functions are read: a brace before a list of cases parses as a `Piecewise`, a new kind of node built with `piecewise([[value, condition], …], otherwise)`. The `otherwise` is optional. Where several cases hold, the first one counts. Code that handles every kind of node needs a case for `piecewise`. The new grammar piece is `piecewiseGrammar`, and `validate` reports a `piecewise` with no cases.

  The last case can be "otherwise": `\text{otherwise}`, `\text{else}` or `\text{elsewhere}` in a LaTeX `cases`, and `otherwise` or `else` in plain text. The `piecewise` bead has a new optional slot for its value, which the input draws and reads aloud. In LaTeX, a comma that ends a case's value is no longer part of it.

  `compute` evaluates piecewise functions: `evaluateExact`, `evaluateFloat` and `compileFloat` give the value of the first case that holds, and none where no case does. A condition with an undefined side, as `1/x > 0` has at `0`, doesn't hold. `holds` can now tell a comparison with infinity, as in `x < ∞`.

  `differentiate`, `findLimit`, `integrate` between bounds, `domain`, `specialPoints`, `compileCurve` and `compileKeyPoints` work on piecewise functions too, by finding where one case gives way to another. So `|x|` written as cases has no derivative at `0`, and the curve of a step is in two pieces, with a dot and a hole at the jump. Where those places can't be solved for, as for `√x > 1`, limits and integrals are `unknown`. An integral without bounds gives no antiderivative.

- 4da1d7d: Products over an index are read, as sums are: `∏_{k=1}^n k` parses as a `Product`, a new kind of node built with `product`. Type `prod` in an input, `\prod` in LaTeX, or `prod` or `∏` in plain text. Code that handles every kind of node needs a case for `product`. The new grammar piece is `productsGrammar` and the new input plugin is `products`; an input with its own list of plugins or stylesheets needs `products.css` too.

  `compute` evaluates sums and products over an index: `evaluateExact`, `evaluateFloat` and `compileFloat` work them out term by term when their bounds are whole numbers with up to 10,000 terms between them. `restrictions`, `findLimit`, `integrate` and derivatives in an expression being evaluated read the terms of one with up to 100.

  A geometric sum to infinity has its exact value: `∑_{n=0}^∞ 1/2ⁿ` is 2, and `∑_{n=0}^∞ xⁿ` has one where −1 < x < 1, which `restrictions` and `domain` give. One whose ratio is too big is reported as `diverges`, a new kind of `EvaluationProblem`, so code that handles every kind needs a case for it. Other sums to infinity have no value yet.

  `differentiate` takes the derivative of a sum over an index term by term.

- 5f5e742: A format can read text that has problems and still give beads, for an editor of the text itself: `latex().read("\\frac{x+\\foo}{2}", { recover: true })`. What's around a problem keeps its structure, something missing becomes an empty slot, and text that can't be read becomes an `unread` bead, a new built-in bead type that every input draws and reads aloud. The problems are still reported in `issues`. Reading without `recover`, and pasting, work as before.

  `defineFormat` needs a new function, `unread(text)`, which writes an unread bead's text back. A parselet can tell that its format is recovering from `reader.context.recovering`.

  The color of unread text in an input is `--bamboo-unread-color`.

### Patch Changes

- 1c0c6b3: Long LaTeX is read, where a few thousand characters used to throw a `RangeError`.
- Updated dependencies [64ca0ea]
- Updated dependencies [de41f64]
- Updated dependencies [2c665e5]
- Updated dependencies [f46225e]
- Updated dependencies [5d45891]
- Updated dependencies [39ae2d1]
- Updated dependencies [3b03980]
- Updated dependencies [9a17e80]
- Updated dependencies [5246d65]
- Updated dependencies [4da1d7d]
- Updated dependencies [5f5e742]
- Updated dependencies [52d6da1]
- Updated dependencies [d1be2fa]
- Updated dependencies [6e97002]
  - @bamboo-math/parse@0.2.0
  - @bamboo-math/strands@0.2.0
  - @bamboo-math/structs@0.2.0

## 0.1.0

### Minor Changes

- First release, for testing. Expect breaking changes in every release.

### Patch Changes

- Updated dependencies
  - @bamboo-math/parse@0.1.0
  - @bamboo-math/strands@0.1.0
