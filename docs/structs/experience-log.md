# Structs experience log

A running, append-only record of experiences using the types in `structs`: what each representation made easy or hard. Used to decide which designs to keep. See [`docs/agents/math-packages.md`](../agents/math-packages.md) for the process.

## Entry format

```
### YYYY-MM-DD — <short title>

- **Structs**: which types were involved
- **Task**: what you were trying to do (package, function)
- **Affordances**: what the representation made easy
- **Friction**: what it made hard or awkward, and the workaround used
- **Alternatives**: other representations considered or wished for, and why
```

Omit fields that don't apply.

## Entries

### 2026-10-06 — Decisions deferred while drafting the first version

These were chosen during the initial design discussion, with known doubts. Revisit them when experience bears on them.

- **Big integers as strings.** Numerators and denominators are decimal strings, so JSON works with no custom serializer, but every arithmetic operation has to parse them with `BigInt`. If `compute` spends a lot of code converting, consider storing `bigint` with `toJSON`/`fromJSON` helpers.
- **Functions vs operators.** `sin`, `ln`, and other built-in functions are known constants applied with `call`, not operators. Operator definitions could have carried properties like parity or periodicity; watch whether `compute` wants those for functions.
- **Paths, not source spans.** Nodes carry no IDs or source locations. Paths should be enough for `check` to point at part of an answer, but mapping a path back to the input contents may need spans once a parser exists.

### 2026-10-06 — Writing the first draft of structs

- **Structs**: all
- **Task**: implementing types, constructors, equality, traversal, and the debug printer
- **Affordances**: Accepting numbers and strings in place of nodes (`add(multiply(2, "x"), 1)`) makes trees short to write in tests. Generic traversal (`children`, `mapNodes`) means equality, path lookup, and `freeSymbols` didn't need per-kind code beyond `children`.
- **Friction**:
  - `Symbol` shadows JavaScript's global `Symbol`, so the type is `SymbolNode` while every other node type has a bare name. If another name collides, consider a consistent `*Node` suffix.
  - `ApplyStyle` is one shape for every operator, so `multiplication` style is allowed on `add` nodes. Typing style per operator id would need the operator registry to be type-level.
  - A negative number can be a negative rational or `negate` of a positive one. The constructors don't pick one; a parser will have to, and `check` may need to treat them alike.
  - The empty set is a finite set with no elements and a style for `∅` vs `{}`, rather than its own kind. Union and intersection are operators, not set kinds. Both choices were made because they avoided new kinds; see whether `compute` agrees.
  - Printing needs precedence, which the operator definition carries only for printing. Power's right-associativity is special-cased in the printer, since the definition has no associativity direction.
- **Alternatives**: Summation, products, integrals, and limits also bind variables but have no node yet. Adding them means extending `freeSymbols` in `traverse.ts`, which suggests binders might deserve a shared shape.
