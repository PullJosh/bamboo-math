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

### 2026-10-06 — Building the playground's structs showcase

- **Structs**: all
- **Task**: writing about 200 example cards in `apps/playground/src/structs/examples.ts`, each built with the structs builders, to show everything structs can represent
- **Affordances**:
  - Plain JSON nodes made the showcase trivial to render: every card just prints the builder's result. Paths from `visit` read well in a table, and `equals`/`identical` made the style-vs-value distinction easy to demonstrate.
  - Strings and numbers standing in for nodes kept most examples to one line.
- **Friction**:
  - `interval()` and `approximate()` take no style argument, so `]0, 1[` and a scientific-style approximate need `withStyle()`. `vector()`, `matrix()`, and `apply()` take one. Builders are inconsistent about it.
  - Implicit multiplication needs `apply("multiply", [2, "x"], { multiplication: "implicit" })`, much longer than `multiply(2, "x")`. It's the most common way multiplication is written in school math, so it may deserve its own builder.
  - `grouped()` only accepts `Apply`, so `f(x)` read as a product can't record the parentheses around `x`. Parentheses around a symbol or number (`(x)`, `(-3)`) have nowhere to go.
  - Plain numbers lose how they were written: `add(1, 0.5)` stores 1/2 with no decimal style, which is easy to do by accident.
  - Nothing is validated against the registry: `apply("power", [1, 2, 3])`, unknown operator ids, `multiplication` style on `add`, a style whose digits disagree with the value, and `interval("[", 5, 1, "]")` are all accepted. Listed under "Accepted without checks" in the playground.
  - `root(radicand, index)` puts the index second, which reads backwards next to how ∛8 is said ("cube root of 8") but matches `sqrt(x)`.
- **Alternatives**: The playground's "Not yet representable" section lists gaps found while choosing examples. Beyond the binders already noted (derivatives, integrals, sums, limits): piecewise functions, log with a base, ∈ and ⊆ relations, ≈, congruence, inverse functions and composition, function signatures, repeating decimals, units and degrees, ratios, and ellipses. Floor, ceiling, gcd, binomials, transpose, and det can be context operators, but are common enough that built-ins may be better.

### 2026-10-06 — Inverse trig notation as a constant style

- **Structs**: `Constant`
- **Task**: letting `arcsin`, `arccos`, and `arctan` record whether they were written `arcsin x` or `sin⁻¹ x`
- **Affordances**: Making it a style meant `equals` treats `arcsin` and `sin⁻¹` as the same with no extra code, and `withStyle` worked once the type allowed it.
- **Friction**: `Constant` was one interface, but only three names can carry this style. It is now a distributive type, `ConstantOf<N>`, so `constant("sin", { notation: "inverse" })` and `withStyle(constants.pi, …)` are type errors. `constants` is typed per name, so `constants.arcsin` gets the styled shape. The cost is a more complicated type for a simple node, and the printer has to check `"style" in node` before reading it.
- **Alternatives**: Representing `sin⁻¹` as `power(sin, -1)` would match how it's written, but it would make `sin⁻¹ x` and `(sin x)⁻¹` easy to confuse, and `compute` would have to recognize that pattern. There is still no `arcsec`, `arccsc`, or `arccot` for `sec⁻¹` and similar to style.

### 2026-10-06 — Unary plus-or-minus

- **Structs**: `Apply` with `plusMinus`, operator registry
- **Task**: representing `±3` and `x = ±√2`
- **Affordances**: Arity is a range in the operator definition, so allowing one argument was a one-line registry change, and `plusMinus(a, b?)` stays one builder.
- **Friction**: Minus is split into two operators, binary `subtract` and unary `negate`, while ± is now one operator with arity 1–2. The two choices are inconsistent; `compute` will see `negate(x)` but `plusMinus(x)`. An operator definition has a single `notation`, so the printer special-cases "infix given one argument" to print it as a prefix. A unary ± also borrows the binary precedence (50, not negate's 70), so `2 · ±3` prints with parentheses.
- **Alternatives**: A separate unary operator (say `plusMinusUnary`) to mirror `negate`, or merging `negate` into `subtract` with arity 1–2 to mirror this. Either would make minus and ± consistent.

### 2026-10-06 — Styled multiplication builders

- **Structs**: `Apply` with `multiply`
- **Task**: making styled products short to write, after the playground showcase found `apply("multiply", [2, "x"], { multiplication: "implicit" })` too long (see "Building the playground's structs showcase")
- **Affordances**: `multiply.implicit(2, "x")`, `.times`, `.dot`, and `.cross` read well at the call site, and all of the playground's long-form products became one short call.
- **Friction**: `multiply` takes any number of factors, and a factor can be any node object, so a trailing options argument can't be told apart from a factor. That's why the variants are properties on the function instead. `divide` is binary and could take a third style argument, but it has no shorthand yet, so `divide` and `multiply` are styled differently for now.
- **Alternatives**: `multiply([2, "x"], { multiplication: "implicit" })` (an array first, then options) was considered, but it is longer and the array form differs from `add(…)`. Separate top-level builders such as `implicitMultiply` would clutter the exports.

### 2026-10-06 — Dropping the "cross" multiplication style

- **Structs**: `ApplyStyle`
- **Task**: removing `multiplication: "cross"` (and `multiply.cross`) at the user's request
- **Affordances**: Style is only how something was written, and "cross" printed the same `×` as "times", so it recorded nothing extra.
- **Friction**: The cross product is a different operation, not a different way of writing one. It isn't commutative, but `multiply` is registered as commutative, so `u × v` stored as `multiply` would let `compute` reorder it wrongly. It is now listed in the playground's "Not yet representable" section.
- **Alternatives**: A built-in `cross` operator (binary, not commutative, infix `×`), or one defined in a context until vectors get more support.

### 2026-10-06 — Styled division builders

- **Structs**: `Apply` with `divide`
- **Task**: adding `divide.fraction`, `divide.slash`, and `divide.obelus` to match the `multiply` variants (see "Styled multiplication builders")
- **Affordances**: Using the same pattern as `multiply` keeps the two consistent. `divide` is binary, so a third style argument would also have worked, but matching `multiply` mattered more.
- **Friction**: While testing, it turned out `toDebugString` ignored `division` style entirely, printing `6 ÷ 3` as `6 / 3`. It now prints an obelus. A fraction bar and a slash both still print as `/`, since the debug string is one line.

### 2026-10-06 — Square brackets and braces as grouping

- **Structs**: `ApplyStyle.grouped`
- **Task**: recording which grouping symbols were used, as in `2{3[4(x + 1)]}`, not just that some were
- **Affordances**: Changing `grouped` from `true` to `"round" | "square" | "curly"` kept it one field. `grouped(node)` still defaults to parentheses, so existing calls didn't change.
- **Friction**: Bracket names now differ across styles. `grouped`, `VectorStyle.brackets`, and `MatrixStyle.brackets` say `"round"`/`"square"`, but `IntervalStyle.openEnd` says `"parenthesis"`/`"reversedBracket"`. Grouping still only works on `Apply`, so `[x]` or `(-3)` can't record their brackets (see "Building the playground's structs showcase").
- **Alternatives**: A shared `Brackets` type used by every style that names brackets. Moving grouping to a wrapper node, or to a style any node can carry, would cover symbols and numbers too.

### 2026-10-06 — sin²x and sin x as styles

- **Structs**: `ApplyStyle.power`, new `CallStyle`
- **Task**: recording `sin²x` vs `(sin x)²`, and `sin x` vs `sin(x)`
- **Affordances**: Both are styles, so the trees stay what they mean: `sin²x` is still `power(call(sin, x), 2)`, and `equals` treats every spelling the same. `power.onFunction(…)` and `call.bare(…)` follow the shorthand pattern of `multiply.implicit`. `power.onFunction` takes a `Call`, so the type catches the common mistake.
- **Friction**:
  - The style describes the power's base, not the power itself, so `withStyle(power("x", 2), { power: "onFunction" })` is accepted and silently ignored. This is the same per-operator style problem as `multiplication` on `add`.
  - `call` is variadic, so a style can't be a trailing argument. `call.bare` takes exactly one argument, since `sin x, y` isn't something people write.
  - Printing needed a `call` + `power` special case: the exponent goes between the function name and its argument.
  - `(sin x)²` still can't record its parentheses, because `grouped()` only accepts `Apply` nodes, not calls. That gap has now come up three times (`(x)`, `(-3)`, `(sin x)`), which is a strong sign grouping should be a style any node can carry.
- **Alternatives**: Putting the exponent position on the call ("my result is squared, written on my name") was rejected. It would put information about the power on a different node, and `compute` would have to look in two places.

### 2026-10-06 — parseDecimal is no longer exported

- **Structs**: `Rational`
- **Task**: reviewing which rational helpers belong in the public API
- **Friction**: `parseDecimal` returns an unreduced bigint pair, not a node. Outside structs, `decimal()` covers every use and gives a proper node, so exporting the parser only added a second, easier-to-misuse way to read decimals. It is still used inside `build.ts`. `rationalParts` and `rationalFromBigInts` stay exported as the pair `compute` will use to do bigint arithmetic on string-stored rationals (see "Decisions deferred while drafting the first version").
