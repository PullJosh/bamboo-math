# Compute

Functions that manipulate structs in the direction of a CAS: expanding, factoring, combining like terms, and solving equations that are linear or quadratic in a variable. Every function reports what it did as a trace. See `docs/agents/math-packages.md`.

## Language

**Computation**:
What a compute function returns: the resulting node and the steps that produced it.
_Avoid_: Result (the result is one part of a computation), output

**Step**:
One rewrite of a tree by one rule, recorded with the whole tree before and after, the path of the part rewritten, and any substeps it was made of. A trace is the list of steps a computation took.
_Avoid_: Action, operation, transformation

**Trace**:
The steps of a computation, in order. Steps nest, so a trace can be read as a summary or in full detail.
_Avoid_: Log, history, derivation

**Rule**:
A named kind of step, such as distributing or factoring a difference of squares. A rule defines what details its steps carry and how to describe them in words.
_Avoid_: Strategy, method, transform

**Validity**:
Whether a step's after is mathematically equal to its before. Every step compute takes is valid; invalid steps are reserved for showing common mistakes.
_Avoid_: Correctness

**Factor completely**:
Apply factoring rules in textbook order (greatest common factor first, then special patterns and trinomials) until no factor can be factored further over the integers.
_Avoid_: Fully factor, simplify

**Highlight**:
A correspondence recorded on a step: these parts of the before became those parts of the after, optionally labeled with a role such as `"gcf"` or `"a"`. A UI colors each correspondence the same on both sides.
_Avoid_: Mapping, link

**Operation**:
A compute function apps call, such as `expand` or `factor`: rules run by the engine, acting on every subexpression of the node it is given.
_Avoid_: Command, transform

**Factoring method**:
A rule `factor` can try, such as the greatest common factor or the AC method. Apps can pass their own alongside the built-in ones.
_Avoid_: Technique, strategy

**Whole sum**:
A chain of `+` and `−` taken as one sum, not a piece of a longer one: `x + 2` is a piece of `x + 2 − 3`. Rules that work on sums match only whole sums, so a pass rewrites each sum once.
_Avoid_: Top-level sum
