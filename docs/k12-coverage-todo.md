# K–12 coverage todo

Items marked **Decide** are still open; they're decided when the work reaches them.

The long-term list of what `structs`, `compute` and a new graphing package need so that everything commonly taught in US K–12 math can be written and computed. It is built from the 817-item sample in [`docs/research/k12-problems/`](research/k12-problems/README.md).

Scope decisions so far:

- **`compute` gives results, not steps.** It finds answers by whatever method is best. Carrying out a named strategy step by step (make ten, long division, completing the square as a shown procedure) is out of scope. Rewrites into a form, such as vertex form or simplest radical form, are in scope as computations.
- **Checking answers for form belongs to `check`.** `compute` answers mathematical questions, such as whether two expressions are equivalent or whether a struct matches a pattern. `check` packages the kinds of answer checking common in each math class into tidy APIs: "is it simplified", "factored completely", "in terms of π", "`a + bi` form".
- **Units are first class.** Quantities with units are structs, and `compute` converts, combines and checks them.
- **Geometry, statistics and probability, number theory and K–5 number work, and integrals and series are all in scope.**
- **`structs` and `compute` are about correct calculation, not about matching how a lesson writes things.** Notation that only exists to teach or assess, such as blanks (`□`), number names, unit form, and a strategy recorded as a chain of equations, stays with the app or `check`.
- **Graphing has its own package**, `@bamboo-math/graph`. It works out what to plot for relations, points, curves, surfaces and inequalities on a number line, in a coordinate plane, or in 3D space, in Cartesian, polar, cylindrical or spherical coordinates. It also draws finished images of graphs, as SVG with alt text, since every app that puts a graph on paper or in a page needs the same thing. It doesn't draw interactive graphs, and it doesn't lay out diagrams, data displays or geometric figures; that is application code.

Band tags show where each item first matters: **K2**, **35** (grades 3–5), **68** (grades 6–8), **A1G** (Algebra 1 and Geometry), **A2P** (Algebra 2, Trigonometry, Precalculus), **CS** (AP Calculus and Statistics). ✅ marks what exists today.

## structs

### Numbers

- ✅ Integers, decimals, fractions, mixed numbers, percents and scientific notation as rational styles.
- ✅ Approximate numbers with significant digits.
- [ ] Repeating decimals: a rational style with the repeating digits, over all of the digits after the point (`0.\overline{135}`) or only the last ones (`0.4\overline{6}`). **68**
- [ ] Thousands separators kept in a number's style (`16,452`). **35**
- [ ] Calculator E-notation as a scientific style variant (`2.4E-5`). **68**
- [ ] Where the minus sign of a fraction was written (`-\tfrac pq`, `\tfrac{-p}q`, `\tfrac p{-q}`), if a rational's style doesn't already keep it. Negative mixed numbers (`-1\tfrac12`). **68**
- [ ] Complex numbers: check that `a + bi` with symbolic `a` and `b` and `r(\cos θ + i \sin θ)` read well as existing nodes. Add `cis` as a known function. **A2P**

### Operators

- ✅ `+ − × ÷`, negate, power, root, abs, factorial, `±`, and/or/not, union, intersection, set difference.
- [ ] Floor and ceiling, including greatest-integer brackets `[\![x]\!]`. **A1G**
- [ ] `mod`, `gcd` and `lcm` as operators or known functions. **68**
- [ ] Ratio `a : b`, including chained ratios (`3 : 5 : 2`) and a scale with units on both sides (`1 in : 4 ft`). **68**
- [ ] Binomial coefficient `\binom nk`, and permutations and combinations `{}_nP_r` and `{}_nC_r` as notations for it. **A1G**
- [ ] Function composition `f ∘ g`. **A2P**
- [ ] Inverse function `f^{-1}`, alongside `FunctionDerivative`: a function itself, not a power. **A1G**
- [ ] Vector and matrix operators: dot product, cross product, magnitude `‖v‖`, determinant (`det A` and bars), transpose, augmented matrix `[A | b]`. **A2P**
- [ ] Complex operators: conjugate, `Re`, `Im`, `arg`. **A2P**

### Relations

- ✅ `= ≠ < ≤ > ≥` chains, systems.
- [ ] More relation operators: `≈`, `≅` (congruent), `∼` (similar), `∥`, `⊥`, `∈`, `∉`, `⊂`, `⊆`, and `≡` if needed. **35 → A1G**
- [ ] Mapping rules `(x, y) → (2x, 2y)`, as a lambda on points or as its own node. **68**
- [ ] A labelled relation, `H_0: μ = 9`. **CS**
- [ ] Side conditions written beside an expression or equation: `x ≠ 2`, `n ≥ 2`, `k ∈ ℤ`, `0 ≤ t ≤ 2π`. These could be a "with conditions" node, or a system. **A2P**

### Units and quantities

- [ ] A **quantity**: a value times a unit expression (`5 cm`, `30 mi/h`, `9.8 m/s²`, `\$3.50`, `63¢`). **K2**
- [ ] A unit registry. It needs length, area, volume, mass and weight, capacity, time, temperature, money, angle (degrees, radians), data (KB, MB) and generic "units" / "square units". It needs both US customary and metric units. **K2 → CS**
- [ ] Compound units: products, quotients and powers (`ft³/min`, `people per square mile`). **68**
- [ ] Mixed-unit quantities: `4 ft 6 in`, `7 lb 8 oz`, `1 h 25 min`. **35**
- [ ] Clock times (`3:45 p.m.`) as a point in time, not a duration. **K2**
- [ ] Degrees on expressions, `(3x + 20)°`, and trig functions of degree arguments, `\sin(3x − 7)°`. **68**
- [ ] Unit fractions inside expressions for dimensional analysis: `\frac{5280 \text{ ft}}{1 \text{ mi}}`. **A1G**

### Functions and sequences

- ✅ Calls, lambdas, known trig, log and exp functions, function derivatives.
- ✅ Piecewise functions: cases of a value and a condition, with an optional `otherwise`.
- [ ] A function defined by a table of values, with non-uniform inputs allowed. **68 → CS**
- [ ] Sequences: terms with index subscripts (`a_n`, which context may already cover), explicit and recursive definitions with a starting term and a domain (`a_n = a_{n−1}(1.035)` with `a_0 = 5000`, for `n ≥ 1`), and a list with an ellipsis (`12, 6, 3, \tfrac32, …`). **35 → A2P**

### Calculus

- ✅ Derivatives (every notation), function derivatives, limits (one-sided, at infinity).
- ✅ Sums and products over an index (`Summation`, `Product`), with an infinite upper bound.
- [ ] A sum written out with an ellipsis (`2 + 5 + 8 + ⋯ + 59`, `1 + x + \frac{x^2}{2!} + ⋯`). **A2P**
- [ ] **Integrals**: indefinite with `+ C`, definite, improper (bounds `±∞`), and variable bounds with a dummy variable (`\int_a^x f(t)\,dt`). It binds its variable. **CS**
- [ ] The evaluation bar: `[F(x)]_a^b`, `F(x)|_a^b`, and `\left.\frac{dy}{dx}\right|_{x=a}`. **CS**
- [ ] Differentials `dx`, `dy` as standalone quantities (`dV = 4πr²\,dr`). **CS**
- [ ] Inverse-function derivative `(f^{-1})′(a)`, which follows from the inverse-function node. **CS**
- [ ] Differential equations with initial conditions. These are probably equations plus a system already; check this. **CS**

### Sets, logic and probability

- ✅ Finite sets, intervals, set-builder, union, intersection, known number sets.
- [ ] Complement `A^c`, `A′`, `\bar A` (three spellings, one meaning). **A1G**
- [ ] Probability `P(A)`, `P(A ∩ B)`, `P(A | B)`, `P(X ≤ k)`, with events that are relations on random variables, set expressions, or phrases (`P(\text{female} | \text{soccer})`). **68**
- [ ] Expected value and variance `E(X)`, `Var(X)`, and distribution statements `X ∼ B(n, p)`, `N(μ, σ)`. **CS**
- [ ] **Decide:** how statistics symbols are represented. `x̄`, `p̂`, `ŷ`, `μ_{\bar x}` and `σ_{\hat p}` carry meaning, and a hat can sit over a whole expression (`\widehat{\ln y}`). They could be symbols with accents in their names, or nodes that say "mean of", "estimate of". **CS**
- [ ] A data set: a list of values, a frequency table, or paired data. It may be a tuple, or its own node. **K2 → CS**

### Geometry

- [ ] **Geometric objects as new node kinds**, built from named points. The notation they must cover:
  - named points with coordinates `A(7, 1)`
  - segment `\overline{AB}` versus its length `AB`
  - ray `\overrightarrow{AB}` and line `\overleftrightarrow{AB}`
  - angle `∠ABC` and its measure `m∠ABC`
  - triangle `△ABC`, and polygons by vertex string (`QUAD`), where the vertex order matters
  - arc `\overset{\frown}{TR}` and its measure
  - circles
  - prime images `A′`, `A″`
  - three-letter collinear names `\overline{STU}`
    **35 → A1G**
- [ ] Transformations as values: translation by a vector, reflection over a line, rotation about a point by an angle, dilation from a center by a factor, and their compositions. They may be given by named parts of a figure ("reflect over `\overline{BC}`"). **68**
- [ ] Points in other coordinate systems: polar `(r, θ)` and 3D `(x, y, z)`. These are tuples whose meaning comes from context or style. **A2P**
- [ ] Parametric curves, `x = f(t)`, `y = g(t)` with an interval for `t`. They may be a system plus a condition, or a vector-valued function `r(t) = ⟨x(t), y(t)⟩`. **A2P**

### Out of scope unless you say otherwise

- Blanks and placeholders (`□`, `?`, `_`), including a blank where a relation symbol goes. An app can use an ordinary symbol and say in its context which one is the unknown.
- Number names (`five hundred eighty-three`), unit form (`7 hundreds 0 tens 6 ones`), and the `644 R 3` remainder notation. `compute` still finds a quotient and remainder.
- Equation chains recorded as a strategy (`8 + 6 = 8 + 2 + 4 = 10 + 4 = 14`). `holds` can already check each link of a relation chain.
- A function given only as a graph of segments and semicircles. Apps turn it into a piecewise function.
- Written algorithm layouts: vertical arithmetic with carry marks, long division, partial quotients, synthetic division.
- Proofs (two-column, paragraph, induction) and multi-line derivations with step reasons.
- Word answers and explanations.
- End-behavior statements ("as `x → ∞`, `f(x) → −∞`"). Apps can write them with the `Limit` struct.
- Compass-and-straightedge constructions as answers.

## compute

### Foundations used everywhere

- ✅ `simplifyArithmetic`, `evaluateExact`, `evaluateFloat`, `holds`, `substitute`.
- [ ] **Equivalence** of two expressions or equations. Most answer checking reduces to it, and AP grading accepts unsimplified answers. It can be symbolic where possible and randomized evaluation elsewhere. `check` will lean on it.
- [ ] **Pattern matching**: whether a struct matches a pattern or template, with wildcards that bind to subtrees. This is the general tool `check` builds its answer-form rules on.
- [ ] **Rounding**: to a place, to significant figures, truncation, rounding up as context needs (17 sales, 5 buses, sample size), and rounding to cents. **35**
- [ ] **Numeric root finding**, for `f(x) = g(x)` to a given precision. **A1G**

### Number and arithmetic (K–8)

- [ ] Quotient and remainder, divisibility, parity. **K2 → 35**
- [ ] Factors, multiples, primality, prime factorization, GCF and LCM. **35 → 68**
- [ ] Number-form conversions: fraction ↔ decimal ↔ percent ↔ mixed number, improper ↔ mixed, and terminating or repeating detection with the repeating digits marked. **35 → 68**
- [ ] Scientific notation: normalize to `[1, 10)` and convert both ways. **68**
- [ ] Place value: the digit and value of a place, and the expanded form of a number (a sum that stays unsimplified as an answer). **K2 → 35**
- [ ] Compare and order numbers given in different forms. **K2 → 68**
- [ ] Classify a number as natural, whole, integer, rational or irrational. Bound an irrational between integers or decimals (`1.4 < √2 < 1.5`). **68**

### Exponents, radicals and logs

- [ ] Simplest radical form: extract the largest square (or nth-power) factor, combine like radicals, rationalize denominators (including with conjugates). **A1G**
- [ ] Convert between rational exponents and radicals. Apply exponent laws with negative and rational exponents. **68 → A1G**
- [ ] Log rules: expand, condense, change of base, exact evaluation (`log₂ 8 = 3`). **A2P**
- [ ] Rebase exponential models: `ab^x ↔ ae^{kx}`, `(1.02)^{t/7} ↔ (1.00283)^t`, doubling time and half-life. **A2P**

### Polynomials and rational expressions

- ✅ Expand, collect, combine like terms, factor (GCF, trinomial, perfect square, difference of squares and cubes, grouping), cancel, restrictions.
- [ ] Polynomial division with quotient and remainder. Remainder and factor theorems. **A2P**
- [ ] Polynomial forms: standard form, vertex form (by completing the square), factored and intercept forms, and degree and leading coefficient when terms are out of order. **A1G**
- [ ] Factoring beyond the textbook methods: quadratic in form, a subexpression as a unit (`u = x + 2`), over ℂ (`x² + 4`), and by rational roots for higher degrees. **A2P**
- [ ] Combine rational expressions over a common denominator. Simplify complex fractions. **A1G**
- [ ] Partial fraction decomposition. **A2P → CS**
- [ ] Binomial expansion and a single binomial coefficient. **A2P**

### Solving

- ✅ One variable, linear or quadratic, with symbolic coefficients; trig solution sets.
- [ ] Linear inequalities (flipping when multiplying by a negative), compound inequalities, and the solution as an interval or union. **68 → A1G**
- [ ] Absolute value equations and inequalities. **A1G**
- [ ] Radical and rational equations, rejecting extraneous solutions. **A1G → A2P**
- [ ] Polynomial equations of higher degree: factorable ones, rational roots, and all complex roots. **A2P**
- [ ] Polynomial and rational inequalities by sign analysis. **A2P**
- [ ] Exponential and log equations, rejecting values outside the domain. **A2P**
- [ ] Trig equations beyond today's: quadratic in `sin x`, multiple angles, and solutions restricted to an interval. Inverse trig with principal values. **A2P**
- [ ] Systems: 2×2 and 3×3 linear, linear–quadratic, and classifying none, one or infinitely many solutions. **68 → A2P**
- [ ] Systems of inequalities: the feasible region's vertices. **A1G**

### Functions

- [ ] Domain and range, including from a restriction such as `x ≥ 0`. Domain exists today as restrictions; range is new. **A1G**
- [ ] Composition, with its domain. Inverse, choosing a branch or restricting the domain. **A1G → A2P**
- [ ] Features: intercepts, vertex and axis of symmetry, extrema, intervals of increase and decrease, end behavior, even or odd. **A1G → A2P**
- [ ] Asymptotes: vertical, horizontal and slant. Holes. Some of this already exists in `specialPoints`. **A2P**
- [ ] Average rate of change over an interval. **A1G**
- [ ] Identify a transformation of a parent function (shifts, stretches, reflections). **A1G**
- [ ] Evaluate table-defined functions. Evaluating piecewise functions is done; their derivatives, limits, integrals and domains aren't. **A1G → CS**

### Sequences and series

- [ ] Classify a sequence as arithmetic or geometric, find the nth term, and convert between explicit and recursive forms. **A1G**
- [ ] Finite arithmetic and geometric sums by their formulas. Evaluating sigma notation with finite bounds, and infinite geometric sums, is done. **A2P**
- [ ] Repeating decimal → fraction (also by series). **68 → A2P**

### Trigonometry

- [ ] Exact values at special angles, in degrees and radians. Convert degrees ↔ radians. Coterminal angles reduced to `[0, 2π)`. **A1G → A2P**
- [ ] A trig value from another ratio and a quadrant. **A2P**
- [ ] Identities: simplify trig expressions, verify an identity (equivalence), and rewrite with sum/difference, double-angle and half-angle formulas. **A2P**
- [ ] Solve triangles: right-triangle trig, law of sines (with the ambiguous case giving 0, 1 or 2 triangles), law of cosines, and area formulas. **A1G → A2P**

### Complex numbers

- [ ] Arithmetic to `a + bi` (powers of `i`, dividing by the conjugate, `√−a = i√a`), even with symbolic `a` and `b`. **A2P**
- [ ] Modulus, argument, polar and cis form, De Moivre, and all `n` nth roots. **A2P**

### Vectors and matrices

- [ ] Vector arithmetic, magnitude, direction angle, unit vector, dot product, and the angle between vectors. **A2P**
- [ ] Matrix arithmetic, multiplication, determinant, inverse, RREF, solving `AX = B`, and a matrix as a transformation of points. **A2P**

### Conics, polar and parametric

- [ ] Convert a conic to standard form by completing the square. Read its features: center, vertices, foci, directrix, asymptotes, eccentricity. Classify a conic from its general form. **A1G → A2P**
- [ ] Convert polar ↔ rectangular coordinates for points and equations. **A2P**
- [ ] Eliminate the parameter. **A2P**

### Calculus

- ✅ Differentiate (with dependent symbols for implicit differentiation), carry out derivatives, find limits.
- [ ] Critical points, extrema, inflection points, and the sign of `f′` and `f″` on intervals. **CS**
- [ ] The point `c` that the Mean Value Theorem guarantees. **CS**
- [ ] Tangent lines and linearization. **CS**
- [ ] **Integrate**: antiderivatives by the basic rules, u-substitution, integration by parts, partial fractions and inverse-trig forms. **CS**
- [ ] Definite integrals: exact, by numeric quadrature, and improper as limits. The derivative of an integral with variable bounds (FTC with the chain rule). **CS**
- [ ] Riemann sums (left, right, midpoint, trapezoid), uniform or from table x-values. **CS**
- [ ] Area between curves, volume (discs, washers, known cross sections), arc length, average value. **CS**
- [ ] Separable differential equations with an initial condition. Euler's method. **CS**
- [ ] Parametric and polar derivatives and areas. **CS**
- [ ] Series: convergence tests, radius and interval of convergence, Taylor and Maclaurin polynomials, and error bounds. **CS**

### Units

- [ ] Convert between units, within a system and across systems. **35**
- [ ] Arithmetic on quantities: add like units, multiply and divide to get compound units, and check dimensions. **68**
- [ ] Normalize mixed units, both ways (`54 in ↔ 4 ft 6 in`). **35**
- [ ] Time: elapsed time between clock times, and a.m./p.m. rollover. **35**

### Geometry

- [ ] Coordinate geometry: distance, midpoint, slope, partitioning a segment by a ratio, line equations from points or a slope, and parallel and perpendicular tests. **68 → A1G**
- [ ] Apply transformations to points and figures, compose them, and find a transformation that maps one figure onto another. **68 → A1G**
- [ ] Congruence and similarity tests, and the scale factor. **A1G**
- [ ] Measurement formulas for the named shapes: perimeter, area, surface area and volume (rectangle through sphere). The area of a polygon from its vertices. Arc length and sector area. **35 → A1G**
- [ ] Pythagorean theorem and its converse, and the triangle inequality. **68**
- [ ] Circle features from an equation (center, radius). **A1G**

### Statistics and probability

- [ ] Measures of center and spread: mean, median, mode, range, quartiles, IQR, MAD, standard deviation (population and sample), five-number summary, outlier fences. **68 → CS**
- [ ] **Decide:** which quartile convention is the default. Middle school uses the median of each half; calculators differ.
- [ ] z-scores. Normal, binomial and geometric pdf, cdf and inverse cdf, and t and χ². **A2P → CS**
- [ ] Regression: least-squares linear fit, `r`, `R²`, residuals, and exponential, power and quadratic fits. **68 → CS**
- [ ] Two-way tables: marginal and conditional relative frequencies, and filling missing cells. **68**
- [ ] Counting: factorial, permutations, combinations, and sample spaces. Probability rules, independence, and expected value and variance. **68 → CS**
- [ ] Inference: confidence intervals and test statistics, degrees of freedom (including Welch's), and p-values with the tail chosen by `H_a`. **CS**
- [ ] Seeded random simulation. **CS**

## graph

The data values needed to draw relations, points, curves, surfaces and inequalities in a coordinate space, and finished images of them. Data displays (box plots, histograms), geometric figures, K–5 visual models and algorithm layouts are left to apps: they draw them from numbers `compute` gives, such as a five-number summary or a regression line.

- ✅ **Decided:** sampling (`compileCurve`, `compileRegion` and the rest) stays in `compute`, which runs it in workers, and is called from here.
- ✅ Images of the plane and the number line, with alt text: `graphImage`.
- [ ] Images of graphs in 3D.

### Spaces and scales

- [ ] Spaces: number line, Cartesian plane, 3D Cartesian space, polar plane, and cylindrical and spherical space. Convert between them. **K2 → CS**
- [ ] Nice axis ranges from the features of what's plotted (intercepts, vertex, extrema, intersections, asymptotes), so the interesting part is in the window. **A1G**
- [ ] Tick values: nice steps, steps that fit fractional labels (from their LCD), multiples of `π/n` with exact labels `\frac{kπ}{n}`, and log scales. Images have all but log scales, for a step that's given. **35 → A2P**

### Number lines

- [ ] Points at exact values. **K2**
- [ ] Solution sets of one-variable relations: intervals and rays with open or closed ends, unions, isolated points, and discrete points for integer solutions. **68 → A2P**

### Plane

- ✅ Sampling `y = f(x)` in pieces split at special points.
- [ ] Points and finite point sets, including discrete sequences `(n, a_n)`. **35**
- [ ] Piecewise functions: each piece on its condition's interval, with whether each endpoint is included (a filled or open dot). **A1G**
- [ ] Asymptotes and holes as data: vertical, horizontal, slant and periodic asymptotes, and hole positions. **A2P**
- [ ] Intersections of two curves, exact where `compute` can solve and numeric otherwise. **A1G**
- [ ] Inequality regions: the boundary, whether it is included (solid or dashed), and the region as polygons clipped to the window. Feasible regions of systems, with their vertices. **A1G**
- [ ] Implicit curves `F(x, y) = 0` (circles, conics, `x² + xy + y² = 7`), traced as contours. **A1G → CS**
- [ ] Parametric curves, sampled over the `t` interval with the direction of increasing `t`. **A2P**
- [ ] Polar curves `r = f(θ)`, over the θ-range that closes them, with negative `r` handled. **A2P**
- [ ] Inverse relations: reflect a curve across `y = x`. **A1G**
- [ ] Slope fields: a slope at each grid point. Solution curves through a point by numeric ODE integration. Euler's method points. **CS**
- [ ] Regions between curves, and Riemann rectangles and trapezoids, as polygons. **CS**
- [ ] Vectors as arrows (tail and head). **A2P**

### 3D

- [ ] Surfaces `z = f(x, y)` as a mesh, split where the function breaks. **CS+**
- [ ] Parametric surfaces and space curves. **CS+**
- [ ] Implicit surfaces `F(x, y, z) = 0`, such as spheres and quadric surfaces. **CS+**
- [ ] Surfaces in cylindrical and spherical coordinates. **CS+**
- [ ] Solids of revolution and solids with known cross sections, from a plane region and an axis. **CS**
- [ ] Regions bounded by inequalities in 3D. **CS+**

`CS+` marks 3D graphing that goes beyond the K–12 sample. It's here because you named 3D, cylindrical and spherical spaces.
