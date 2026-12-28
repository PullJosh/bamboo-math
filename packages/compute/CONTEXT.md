# Compute

Functions that manipulate structs in the direction of a CAS: simplifying arithmetic, expanding, factoring, cancelling common factors, combining like terms, collecting, solving equations that are linear or quadratic in a variable or factor into ones that are, and inequalities whose boundaries are solved so, evaluating, testing whether an equation or inequality holds, finding where a curve or surface starts, stops or breaks so it can be sampled for a graph, filling the region or enclosing the solid where an inequality holds, finding a curve's key points, integrating, and finding the curves a graph is dense with points on, as `(−2)^x` is on `±2^x`. Each takes a node and returns a node (or a value), giving back the same node, by identity, where it had nothing to do. See `docs/agents/math-packages.md`.

## Language

**Operation**:
A compute function that rewrites a node, such as `expand` or `factor`. It acts on every subexpression of the node it is given, or only inside the subtree at `at`.
_Avoid_: Command, transform, rule

**Factoring method**:
One way to factor a polynomial, such as the greatest common factor or factoring a trinomial: a function that returns the polynomial's factored form, or undefined when the method doesn't apply. `factor` tries its built-in methods in textbook order on each polynomial and again on each new factor. They're private: apps can't pass their own.
_Avoid_: Technique, strategy, rule

**Extension point**:
A place where a package calls code an app supplies, such as an input plugin or a strands grammar piece. A package's built-ins use the same extension point as an app's own. Compute has none: its operations are calls apps make.
_Avoid_: Hook, plugin

**Extension API**:
Everything an extension point hands to an app's code or lets it call, including the types its signature names. A built-in reaches the operation only through it; anything else it uses is a private helper an app could write for itself.
_Avoid_: Internals, public API (the public API is wider: it also holds the operations themselves)

**Factor completely**:
Apply factoring methods in textbook order (greatest common factor first, then special patterns and trinomials, then grouping) until no factor can be factored further, giving one flat product.
_Avoid_: Fully factor, simplify

**Cancel**:
Divide out the factors a fraction's numerator and denominator have in common, after factoring both completely, along with common numbers. A factor cancels with its opposite (`x − 1` with `1 − x`), leaving −1. What remains is left factored. Cancelling can widen the domain: `x²/x` has no value at 0, but `x` does.
_Avoid_: Reduce, simplify (both say too little about what happens)

**Differentiate**:
Take the derivative of an expression with respect to a variable by the sum, product, quotient, power and chain rules and each known function's derivative. Every other symbol is a constant unless it's a **dependent symbol**, one that depends on the variable, whose derivative stays as written, `dy/dx`, as implicit differentiation needs. In an equation or inequality, every symbol besides the variable is dependent unless the dependent ones are named. The result is tidied (numbers folded and reduced, like terms combined, a quotient's numerator multiplied out) but not factored or cancelled.
_Avoid_: Derive (that's the internal rule-by-rule step), diff

**Carry out**:
Replace a derivative written in a tree, such as `d/dx x³` or `f′(2)`, with what it is, `3x²` or `12`. Evaluating a derivative carries it out first. The derivative of a lone symbol, `dy/dx`, names a quantity and is never carried out.
_Avoid_: Evaluate (that gives a number), expand

**Find a limit**:
Work out the value an expression approaches as a variable approaches a point, by the algebra of limits: each part's limit, combined. Where that meets an **indeterminate form** (0/0 or ∞/∞, or 0·∞, ∞ − ∞, 0⁰, ∞⁰ and 1^∞, which are rewritten into them), it cancels, then uses L'Hôpital's rule. A limit the rules can't settle is **estimated** from values near the point and comes back as an approximate number, never as an exact one. With no limit, a problem says why: no value on a side, sides that differ, oscillation, or unknown.
_Avoid_: Evaluate a limit (evaluating gives a number at a point), compute a limit

**Integrate**:
Find an **antiderivative** of an expression, a function whose derivative it is, by the methods of a calculus course: a table of integrals with a linear inside, substitution, integration by parts, partial fractions and powers of trig functions. Each candidate is checked by differentiating it at sample points, so a method may miss but never gives a wrong answer. `1/x` integrates to `ln|x|`. A **definite integral** is `F(to) − F(from)` for an antiderivative `F`, taken as limits at an infinite bound and on each side of every break between the bounds, so an improper integral converges or **diverges**. One with no antiderivative to be found is **estimated** numerically over a finite interval, and comes back as an approximate number.
_Avoid_: Antidifferentiate, solve an integral

**Constant of integration**:
The symbol added to an indefinite integral's antiderivative, as the `C` of `x³/3 + C`: an ordinary symbol, named `C`, or `C₁`, `C₂` and so on when `C` is taken, and returned beside the value so an app can find it. A definite integral has none.
_Avoid_: Arbitrary constant, `+C`

**Polynomial expression**:
The largest stretch of a tree built by `+`, `−`, `·`, whole-number powers and division by a number. Anything else inside it, such as `sin x` or `1/x`, is an atom. `expand` multiplies out a whole polynomial expression at once.
_Avoid_: Polynomial region

**Atom**:
A part of an expression the polynomial view treats as one opaque base, like a variable: `sin x` in `3 sin x`, or `x + 1` in `2(x + 1)` when nothing multiplies it out.
_Avoid_: Opaque node, leaf

**Term**:
One of the things a sum adds, read with its sign: a negation or a number written with a minus in front is its opposite, subtracted, so `x − 2` and `x + −2` both have the terms `x` and `2` subtracted. A sum is one node however `+` and `−` join it (structs ADR 0001), and a sum inside a sum, grouped or not, has its terms read as the outer sum's.
_Avoid_: Whole sum

**Solved equation**:
What `solveFor` gives besides each value: `variable = …`, with `±` where there are two values.
_Avoid_: Result

**Restriction**:
A condition an expression puts on a variable to have a real value, such as `x ≠ 0` from `1/x` or `x ≥ 0` from `√x`, written as a relation. Restrictions match where `compileFloat` gives NaN, so solving each one's boundary as an equation finds where a curve may break. The domain is read from the expression as written: `x²/x` has the restriction `x ≠ 0` though it simplifies to `x`.
_Avoid_: Constraint, domain condition

**Solution set**:
Every value of a variable that solves an equation, as a set struct, from `solveSet`: a finite set, in increasing order, for what `solveFor` solves or what factors into what it solves, and a set-builder over the integers for the endless solutions of a trigonometric equation, as `{π/2 + kπ | k ∈ ℤ}` for `cos x = 0`. Solutions where the equation has no value are left out, from a set-builder by conditions on its integer, as `{kπ | k ∈ ℤ, k ≠ 0}` for `sin x / x = 0`. `elementsBetween` lists the ones in a range. An inequality's solution set is a union of intervals and lone points, in increasing order, such as `(−∞, −2] ∪ [2, ∞)` for `x² ≥ 4`, found from its **boundary points**: where a link's sides are equal, where a restriction starts or stops holding, and where a `sign` jumps. Between them it holds everywhere or nowhere.
_Avoid_: Solutions (that's `solveFor`'s list), general solution

**Special point**:
A solution of a restriction's boundary where a curve isn't simply continuous: a **hole** (no value, the same finite limit from both sides), a **pole** (running off to ±∞ from a side), a **jump** (different finite limits), an **edge** (a value on one side only; closed when there's a value at the point too), or an **isolated** point.
_Avoid_: Singularity, discontinuity (a special point needn't be either)

**Key point**:
A point on a curve a graph marks for clicking, from `compileKeyPoints`: a **zero**, where its value is 0; its **start**, where its variable is 0 (for y as a function of x, the y-intercept); and a local **max** or **min**. Found exactly by solving where they can be, and by sampling where they can't. `compileEquationKeyPoints` gives those of an equation's curve, which can turn in either variable: where it meets an axis, and its highest, lowest, leftmost and rightmost points. Poles, ends and holes are special points, not key points.
_Avoid_: Intercept (says which axis, which depends on the variable), critical point (includes points that don't turn, as x³'s at 0)

**Piece**:
An unbroken stretch of a sampled curve, drawn as one polyline. Pieces end exactly at special points, at their limits there, and next to a pole with a value of ±∞.
_Avoid_: Segment, branch

**Band**:
A stretch where a sampled curve goes back and forth more often than it's sampled, as `cos(2^x)` does past some `x`, from `compileCurve` and, for a region's boundary, `compileRegion`. It's given as the curve's lowest and highest value at each place, and drawn as a wave between them that's long enough to see, or filled, since a line of any width covers nearly all of it. Pieces leave bands out. Turns hidden between samples are found by bounding the values there with interval arithmetic (`range.ts`).
_Avoid_: Dense part, dense curve (points arbitrarily close together that contain no stretch of a curve)

**Crowded**:
Where the lines of an equation that isn't solved, or of an inequality's boundary, are too close together for the grid to follow, as those of `sin(x² + y²) = cos(xy)` are far out. `compileRegion` gives these places as **areas**, rectangles to fill, and its sides leave them out. They're found by counting changes of sign along the grid, and by looking at irregular places inside its cells for turns the grid hides (`crowded.ts`). It's to a traced line what a band is to a solved one.

**Grain**:
Which way the lines in crowded areas go, and how evenly they're spaced, which `compileRegion` gives when asked, to draw them as waves that can be seen (`grain.ts`). Each place has a **phase**, how many of those waves it is from some place, which is the same all along a line, and a **share**, how much of each wave is on one side of its line: a half where lines are even, and near 0 or 1 where they come in pairs, as at a wave's ends. It's measured from the function around each place, so it's of the real lines, but for how far apart they are. Where lines cross each other they have no grain.

**Filled space**:
The space a sampled surface goes all through where it goes up and down too fast for the grid to follow, as `z = sin(1000xy)` does everywhere. `compileSurface` gives it, and `compileSolid` for an equation, as triangles that enclose it, and leaves it out of the surface's own. An inequality's solid is filled as far as it goes instead. How far the waves go is measured at irregular places around each grid point, away from their trend (`waves.ts`). It's to a surface what a band is to a curve.

**Asymptote**:
A pole a graph draws a line at, from `compileCurve`. Only a proven pole is one: its place solved exactly, as a special point, and its run to ±∞ found by the rules of limits, not estimated from values nearby. A pole found by sampling still ends its pieces at ±∞ but gets no line, since where it is, and whether it's a pole at all, is a guess.
_Avoid_: Pole (any place the curve runs off to ±∞, proven or not)

**Rim**:
A line along which a sampled surface stops at a finite value, from `compileSurface`, as `√(1 − x² − y²)` does around the unit circle. A jump has one on each side.
_Avoid_: Edge (a curve's special point, or a side of a triangle), boundary (what's solved or searched for, whether or not the surface stops there)

**Break**:
A line in the plane of a surface's two variables along which it runs off to ±∞ or jumps, from `compileSurface`, as `1/(x − y)` does along `x = y`. Found where a restriction's expression changes sign between samples, never solved for, so unlike an **asymptote** it isn't proven.
_Avoid_: Asymptote, tear

**Lone point**, **lone line**:
What there is of a sampled surface with none of it around, as all of `√(−x² − y²)` is at the origin, from `compileSurface` as `points` and `lines`. It's where a restriction's `≤` or `≥` only touches its bound. Found by looking between samples for where its expression comes to 0 without changing sign, to within rounding, so unlike a curve's **isolated** point it isn't proven.
_Avoid_: Isolated point (a curve's special point, solved for exactly)

**Region**:
All of the plane where a condition in two variables holds, as `y < x²` does below a parabola, from `compileRegion`. It's given as triangles that fill it. Its boundaries are solved for when all of them can be, for one variable, and otherwise found between samples, as a solid's always are, which can miss what's narrower than a step.
_Avoid_: Area (a number), solid (space's)

**Solid**:
All of space where a condition in three variables holds, as `z > xy` does above a saddle, from `compileSolid`. It's given as triangles that enclose it with no gaps, and it's everything inside them, not the shell they make. An equation's has nothing inside: it's only a side.
_Avoid_: Volume (a number, as an integral gives), region (the plane's), mesh

**Side**:
The part of a region's or solid's outside where one of its relations is about to fail. It's included when that relation holds on it, as `≤` does.
_Avoid_: Surface (what an equation gives), boundary

**End**:
Where the box a solid is sampled in cuts it off, though the solid goes on. Not a side: nothing about the condition changes there.
_Avoid_: Cap, edge

**Dense branch**:
A curve that a graph is dense with points on but contains no stretch of, from `denseBranches`. A negative base to a power with the variable in its exponent has a value only where the exponent is a rational with an odd denominator, so `(−2)^x` is `2^x` at some points and `−2^x` at others, each kind arbitrarily close to every x. Each branch is an ordinary expression with restrictions of where it's dense (`x < 0` for `x^x`), sampled by `compileCurve` with `where`, and holds the points where the shared exponent is a fraction in lowest terms with an odd denominator and a numerator of its parity: `2^x` the even ones, `−2^x` the odd. Powers with the same exponent share a sign; powers with different exponents aren't split, since their signs can be tied together.
_Avoid_: Dotted curve, piece (a piece is a stretch the curve does contain)

**Dense share**:
The share of solutions near a point of a relation whose solutions are only dense there, as `y < (−1)^x`'s are: the shares of the branches that hold, each ⅓ of the exponent's rational values (a third have an even denominator and no value). So ⅔ below y = −1, ⅓ between −1 and 1, and never 1: even where it's highest, most of what's near a point has no value. From `compileDenseShare`; a relation's dense branches are relations, `y < 1` and `y < −1`.
_Avoid_: Density (says nothing about what it's a share of), fill

**Dense curve**, **dense sheet**:
One of the whole curves a dense surface is made of, or whole surfaces a dense solid is. `compileDenseSolid` gives some of the sheets, and `compileDenseSurface` gives the exponent at each vertex, to find the curves by. Whether there's a point somewhere, and on which branch, depends only on the shared exponent there, so where the exponent is constant either every point is on the graph or none is: `x^x = yz` is a hyperbola at each x that's a negative fraction with an odd denominator, and `y < x^x` is a half-plane at each. The 2D graph's rays are the same thing one dimension down.
_Avoid_: Contour, slice (both are cut from something that's there anyway)

**Included boundary**:
A boundary point of a `≤` or `≥` restriction, which is in the domain, as 0 is for `√x`. A boundary of `≠`, `<` or `>` is not. Whether a special point has a value is read from this, not from the float at that point, which rounding can put just across the boundary.
_Avoid_: Closed point

**Exact number**:
A value compute knows exactly: a rational, or a sum of terms q · πᵏ · √r with q rational and r a square-free whole number, as `1 + √2` or `π/2`. It's compute's own value, not a struct: structs record what was written, and `π/2` and `½π` are two spellings of one exact number. `evaluateExact` writes one back in a single spelling, rational part first, then roots, then π, with the minus outside a fraction (`−π/2`, `2√2`, `π√2/4`). Anything else, as ∛2, e or sin 1, is known only approximately.
_Avoid_: Surd (only the roots), symbolic value

**Conditional result**:
What an operation that can lose a condition gives with the condition kept: `{ node, where }`, from `cancelWhere`. `solveFor` and `solveSet` always carry the same `where` beside their results, empty for most inputs. `where` lists **Condition**s (relations, systems, and `and`, `or` and `not` of them) under which `node` equals what was given, wherever that had a value: `x²/x` cancels to `x` where `x ≠ 0`, and `xy = 1` solves to `y = 1/x` where `x ≠ 0`. A condition linear in one symbol is solved for it (`x ≠ −1`, not `x + 1 ≠ 0`). `cancel` gives `node` alone. `conditionOf` writes one as a single condition, `y = x ∧ x ≠ 0`.
_Avoid_: Guarded result, side condition

**Compute client**:
Compute run in web workers, from `computeClient` in `@bamboo-math/compute/client`, with workers that call `serveCompute` from `@bamboo-math/compute/worker`. It has every function compute exports, giving promises of their values, and stops a request that runs past its deadline by replacing its worker. See ADR 0001.
_Avoid_: Worker pool, async compute

**Compiled function**:
A function a compute function returned, as `compileCurve` returns a sampler, kept in the worker that made it with everything it remembers, and called from the page through the **compute client**, one call or a batch (`each`) at a time.
_Avoid_: Remote handle, proxy
