# Compute

Functions that manipulate structs in the direction of a CAS: simplifying arithmetic, expanding, factoring, combining like terms, collecting, solving equations that are linear or quadratic in a variable, evaluating, and testing whether an equation or inequality holds. Each takes a node and returns a node (or a value), giving back the same node, by identity, where it had nothing to do. See `docs/agents/math-packages.md`.

## Language

**Operation**:
A compute function that rewrites a node, such as `expand` or `factor`. It acts on every subexpression of the node it is given, or only inside the subtree at `at`.
_Avoid_: Command, transform, rule

**Factoring method**:
One way to factor a polynomial, such as the greatest common factor or factoring a trinomial: a function that returns the polynomial's factored form, or undefined when the method doesn't apply. `factor` tries methods in order on each polynomial and again on each new factor. Apps can pass their own alongside the built-in ones.
_Avoid_: Technique, strategy, rule

**Factor completely**:
Apply factoring methods in textbook order (greatest common factor first, then special patterns and trinomials, then grouping) until no factor can be factored further, giving one flat product.
_Avoid_: Fully factor, simplify

**Polynomial expression**:
The largest stretch of a tree built by `+`, `−`, `·`, whole-number powers and division by a number. Anything else inside it, such as `sin x` or `1/x`, is an atom. `expand` multiplies out a whole polynomial expression at once.
_Avoid_: Polynomial region

**Atom**:
A part of an expression the polynomial view treats as one opaque base, like a variable: `sin x` in `3 sin x`, or `x + 1` in `2(x + 1)` when nothing multiplies it out.
_Avoid_: Opaque node, leaf

**Whole sum**:
A chain of `+` and `−` taken as one sum, not a piece of a longer one: `x + 2` is a piece of `x + 2 − 3`. Operations on sums read a whole sum's terms together, so each sum is rewritten once.
_Avoid_: Top-level sum

**Solved equation**:
What `solveFor` gives besides each value: `variable = …`, with `±` where there are two values.
_Avoid_: Result
