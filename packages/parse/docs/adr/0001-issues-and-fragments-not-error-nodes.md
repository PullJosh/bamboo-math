# Issues and fragments, not error nodes

- **Status:** Accepted
- **Date:** 2026-10-31

Parsing never throws, and it never puts an error inside what it builds. A parse returns a complete result only when nothing went wrong. Otherwise it returns issues (each with its kind and source range, such as an empty slot or an unmatched bracket) and fragments (the pieces that did parse, each with its source range). Structs therefore never contain a broken node, and `compute` never has to handle one.

When a piece a parselet asks for doesn't parse, the parselet gets `undefined` and usually declines in turn. Only the innermost issue is reported. At the top level, the core skips the item it's stuck on, along with anything a parselet that started there took itself (the rest of a name such as `sin`, but not what a bracket parsed inside it), and starts a new fragment after it, so one bad bead doesn't hide everything after it.

## Considered options

- **Error nodes, as caret-js had** (`MissingNode`, and `UnparseableNode` holding what parsed and the rest): rejected because structs are shared with `compute` and `check`, and every function over structs would have to handle them. caret's `UnparseableNode` also swallowed everything after the first failure, which hides fragments that screen reader features (moving by term, describe) and answer-checking diagnostics need.
- **Placeholder values** standing in for a missing piece: rejected because placeholders leak into fragments.

## Consequences

- An answer with an empty denominator has no struct at all. `check` reports it from the issues, not from a node.
- Every issue kind needs a source range, so diagnostics can point at the beads.
