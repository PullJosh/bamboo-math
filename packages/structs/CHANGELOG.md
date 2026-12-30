# @bamboo-math/structs

## 0.2.0

### Minor Changes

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

- d1be2fa: `substitute` and `substituteAll` give the same shape the builders do: putting 2 in for `n` in `x − n` gives `x − 2`, equal to `subtract("x", 2)`, where it used to leave a minus on the number 2.

## 0.1.0

### Minor Changes

- First release, for testing. Expect breaking changes in every release.
