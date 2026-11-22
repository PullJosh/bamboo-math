# Parselets may give ranges to nodes they build, and source maps are keyed by path

- **Status:** Accepted, not yet implemented (#178)
- **Date:** 2026-11-21

ADR 0002 says source ranges are recorded by the core for every result, and parselets never record them. Ranges are recorded by result identity and turned into paths afterwards. Under structs ADR 0001 that isn't enough:

- **Builders create nodes no parselet returns.** The `negate` in `a − b` covers `− b`, but only the subtraction parselet knows where its `−` was. The experience log also wanted ranges for nodes a parselet names but doesn't return, such as `sin` in `sin x` and `x₁` in `x₁²`.
- **Identity keying forbids sharing.** A parselet must never return a shared node, so every constant is built fresh. And because `grouped` returned a copy, `sin(x)` had to read its own parentheses to keep `x`'s range.

So:

- **A parselet may give a range to a node it builds inside its result**, through the reader. Ranges are the only thing it can say: nothing it records is visible to other parselets, so this is not the fact channel ADR 0002 rules out. The core still records every result's range itself.
- **Source maps are keyed by path.** A node object that appears at two paths gets two ranges, so shared nodes such as `constants.pi` are safe in parse results. `rangeAt(path, root)` already answers by path; what changes is how the core records ranges during a parse.
- **An entry holds the node's range and, when it's grouped, the range inside its brackets.** `x`, `(x)` and `((x))` are one node at one path, so the range inside its brackets is how anything points at `x` alone.

## Considered options

- **The core works out ranges for unrecorded nodes** from their children (the `negate` in `a − b` from `b`'s range): rejected because it can't know where the `−` was, so the range would leave it out.
- **Keep identity keying and make builders preserve identity**: rejected because canonical builders must create wrapper nodes (the `negate`).

## Consequences

- This amends ADR 0002's first bullet ("Parselets never record them") and its consequence that "`x` and `(x)` get separate source ranges". They now share a path, and the range inside the brackets tells them apart.
- `nodeAround` can answer with a `negate` term (`−c` in `a + b − c`) and with the function in a call.
- A node built with no beads of its own (`√x`'s index) still takes the range of the node around it.
