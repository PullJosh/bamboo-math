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

### 2026-10-07 — Reading polynomials off sums

- **Structs**: `Apply` with `add`, `subtract`, `negate`, `multiply`; `Rational`
- **Task**: recognizing like terms, GCFs, and factoring patterns in compute
- **Affordances**: Opaque parts fall out naturally: anything that isn't a sum, product, power, or quotient of numbers and symbols is an atom keyed by its style-free JSON, so `3 sin x + 2 sin x` and `2(x + 1) + 3(x + 1)` combine with no special code.
- **Friction**:
  - Minus has three spellings: `subtract`, `negate`, and a negative rational. Every reader of terms has to normalize all three, and every writer has to pick one. Compute writes `subtract` between terms, a negative coefficient in a leading term (`-2x` as `multiply(-2, x)`), and `negate` only for a coefficient of -1 (`-x`). That rule had to be made up; structs has no opinion.
  - Binary `subtract` and n-ary `add` nest into chains: `2x² - 7x + 3` is `add(subtract(2x², 7x), 3)`. The inner `subtract(2x², 7x)` is itself a sum, so a bottom-up pass would factor `x` out of it before seeing the whole trinomial. Compute's walker passes each node's parent, and operations act only on a "whole sum". This was the biggest source of bugs.
  - Grouping brackets are style, but compute has to read them: a grouped sum inside a sum (`x - (2x + 1)`) is kept as one term until `expand` multiplies it out, while an ungrouped one is read through. Style ends up carrying meaning.
- **Alternatives**: A single n-ary sum node whose terms each carry a sign (`sum([+, 2x²], [-, 7x], [+, 3])`) would remove both the nesting and the three-spellings problems for compute, at the cost of a less direct mapping to how a parser sees `a - b`.

### 2026-10-07 — Carrying style through compute

- **Structs**: `RationalStyle`, `ApplyStyle`
- **Task**: keeping results looking like their inputs (decimals stay decimals, `×` stays `×`) while writing new structure in textbook form
- **Affordances**: Styles are small and typed, so "write the result like these nodes" was easy to express: a combined coefficient of decimals becomes a decimal, and a GCF of fractions is a fraction.
- **Friction**:
  - `integer(2)` and `rational(2)` differ only in style, so comparing a rebuilt monomial to the original needed `equals` (style-free) plus a separate check of the multiplication style. `identical` was too strict (number notation) and `equals` too loose (`x · y` vs `xy`). Choosing which style differences count is per use.
  - Decimal style stores digits that have to agree with the value, so a computed decimal needs new digits generated from the value. It works because the value always terminates when it came from decimals, but there's nothing to keep the digits and value consistent.
  - `toDebugString` writes `negate(multiply(x, y))` as `-(xy)`, an implicit product nested in another as `2((x - 3)(x + 3))`, and `multiply.implicit(fraction(1, 2), "x")` as `1/2x`, which reads as 1/(2x). Fine for debugging, but compute's tests compare these strings.

### 2026-10-07 — A LaTeX printer for the playground

- **Structs**: all, especially `ApplyStyle`, `RationalStyle`, `CallStyle`
- **Task**: printing nodes as LaTeX for the playground's compute examples
- **Affordances**: Every style the showcase has (implicit/times/dot, fraction/slash/obelus, `sin²x`, bare calls, bracket kinds, number notations) mapped directly onto a LaTeX form, so the printer follows the input closely.
- **Friction**:
  - The operator registry's precedence is only for printing, and LaTeX needed a different table anyway: a fraction-bar division is atomic in LaTeX but precedence 60 in plain text. The registry's precedence ended up unused outside `toDebugString`.
  - Implicit multiplication isn't always printable as juxtaposition: `multiply.implicit(2, 3)` would read as `23`, so the printer inserts `\cdot` before a number.
  - `plusMinus` with one argument needs its own precedence case (it borrows the binary one in the registry), as noted in "Unary plus-or-minus". Compute doesn't simplify or evaluate `plusMinus` at all yet.

### 2026-10-31 — Grouping on every kind of node

- **Structs**: `GroupedStyle`, every node's style, `Tuple`, `grouped()`
- **Task**: moving `grouped` from `ApplyStyle` to every node kind for the parser (#150, ADR 0002 in `packages/parse`), so `(x)`, `(-3)`, `(sin x)²` and `(1, 2)` keep their brackets
- **Affordances**:
  - Every style now extends one `GroupedStyle`, so `grouped(node)` is a single generic builder and `toDebugString` groups any node in one place, before the per-kind printing. Compute needed no changes: it only reads `grouped` on sums, and still finds it there.
  - Because grouping is style, `equals(grouped("x"), symbol("x"))` holds with no new code, and a grouped node is a new object, which is what the parser's source ranges need.
  - This closes the gap the log noted three times ("Building the playground's structs showcase", "Square brackets and braces as grouping", "sin²x and sin x as styles").
- **Friction**:
  - Kinds with no style before (symbol, relation, system, set-builder, lambda, tuple) gained a `style` holding only `grouped`, and styles whose only field was required (`MatrixStyle.brackets`, `FiniteSetStyle.notation`, `IntervalStyle.openEnd`, `ApproximateStyle.notation`, `InverseTrigStyle.notation`) had that field made optional, so a node can be grouped without choosing it. `RationalStyle` became `GroupedStyle & (notation | no notation)`. Constants that aren't inverse trig now have a style too, so the printers check `"notation" in style` rather than `"style" in node`.
  - A tuple's brackets moved into its grouping: `tuple(1, 2)` is now the bare list `1, 2`, and a point is `grouped(tuple(1, 2))`. `toDebugString` parenthesizes an ungrouped tuple inside a list or an operator so it stays readable. This is the one place where grouping changes what a node means to a reader (a point vs. a list), even though `equals` still ignores it.
  - Grouping a node that already prints its own brackets (a set, an interval, a vector) doubles them: `({1, 2})`. That's faithful to what was written, but nothing stops a parser from grouping a set by mistake.
- **Alternatives**: A wrapper `group` node was the other option. It would have made `(x)` a separate node without touching every style, but every reader (compute, `equals`, paths) would have had to look through it, which is what ADR 0002 rejects.

### 2026-10-31 — A logarithm's base as its second argument

- **Structs**: `Call` with `constants.log`
- **Task**: representing `log₂ x`, listed under "Not yet representable" since the showcase
- **Affordances**: No new kind or constant: `log₂ x` is `call(constants.log, "x", 2)`, and `call.bare(constants.log, "x", 2)` writes it without parentheses. Paths, traversal and equality needed nothing. Compute's evaluator only needed one case (`ln x / ln b`).
- **Friction**:
  - The meaning of a call's arguments now depends on the function: a second argument is a base only for `log`. Both printers (`toDebugString` and the playground's LaTeX) special-case `log` with two arguments to write the base as a subscript.
  - `call.bare` took exactly one argument ("sin x, y isn't something people write"); it now takes an optional third, `base`, that only means something for `log`. Nothing stops `call.bare(constants.sin, "x", 2)`.
- **Alternatives**: A `logBase` operator, or a base in `CallStyle`. An operator would split logs across `call` and `apply`; a style would put meaning in style.

### 2026-10-31 — The operator registry holds only meaning

- **Structs**: `OperatorDefinition`, `builtinOperators`, `toDebugString`
- **Task**: removing `precedence`, `symbol` and `notation` from operator definitions, since binding power and spelling belong to each way of writing math (root ADR 0001)
- **Affordances**: The built-ins keep their old values as `debugPrecedence`, `debugSymbol` and `debugNotation`, so compute's output didn't change at all. An operator defined with none of them prints as `id(args)`, so a context can add an operator by meaning alone.
- **Friction**:
  - An operator with `debugNotation` but no `debugPrecedence` still has to print unambiguously. It parenthesizes every non-atomic argument and is parenthesized wherever it's an argument, which needed two defaults (atomic for its own arguments, loosest for itself).
  - This confirms "A LaTeX printer for the playground": the registry's precedence was only ever for `toDebugString`, and the playground's LaTeX printer already kept its own table.

### 2026-10-31 — Parsing beads into sums and products

- **Structs**: `Apply` (`add`, `subtract`, `multiply`, `divide`), `ApplyStyle`, `Rational` with integer style, `SymbolNode`, `PathStep`
- **Task**: the first beads → structs parselets and `parseStructs` (#153), including a source map keyed by structs path
- **Affordances**:
  - The builders made parselets one-liners: an infix parselet's build step is just `subtract`, `multiply.times`, `multiply.dot` or `divide.obelus`, so each spelling's style comes from the builder named after it.
  - `visit` and `children` give every node its structs path for free, so the source map and "smallest node around a position" needed no per-kind code.
  - Nodes are fresh objects that builders never copy (`apply` keeps its arguments' identity), so the core could record source ranges by identity.
  - `operatorDefinition(id, context).associative` told the parselet when to flatten `a+b+c` into one sum of three terms, using the structs `Context` the parselets already get.
- **Friction**:
  - Flattening needed "written the same way" to be decided by comparing whole `ApplyStyle`s, so `2×3·4` stays nested while `2×3*4` is one product. A grouped sum won't flatten either, which is right, but only because `grouped` happens to live in the same style object.
  - Recording ranges by identity means a parselet must never return a shared node object. `constants.pi` and friends are shared, so the constant parselets will have to build a fresh node each time.
- **Alternatives**: Keeping every operation binary (`add(add(a, b), c)`) would mirror the source exactly and give `a+b` its own range, but compute and the builders treat sums and products as n-ary, so the parser follows them.

### 2026-10-31 — The structs `Context` beside an input's config

- **Structs**: `Context`
- **Task**: parsing an input's contents on demand, at most once per contents, with a structs `Context` given beside the config (#154)
- **Affordances**: `Context` is a plain object that nothing copies, so the input caches parse results by its identity, next to the root strand and the parselets list. The empty context `{}` is a fine default, since every field is optional.
- **Friction**: An app that builds a fresh but equal `Context` for every render makes the input parse again. Nothing in structs says whether two contexts are the same, so identity is the only cheap key.
- **Alternatives**: Comparing contexts structurally would avoid the reparse, but `functions` holds symbol nodes and `operators` a registry, so it would need a deep equality that structs doesn't offer yet.

### 2026-10-31 — Issues and fragments when beads don't parse

- **Structs**: `Node` (as fragments), `integer`, `add`, `subtract`, `multiply.times`
- **Task**: issues, fragments and skip-and-continue (#155): `2+`, `×3`, unexpected beads and unsupported beads (`sum`, `integral`, `limit`, `piecewise`)
- **Affordances**:
  - Structs needed no change at all. Because issues live beside the result rather than inside it (parse ADR 0001), a struct never holds a broken node, and every fragment is an ordinary struct that `compute` or `toDebugString` could take as is.
  - `sum`, `integral`, `limit` and `piecewise` beads have no struct kind yet, and that cost nothing: the parselet declines with `unsupported`, and nothing has to stand in for the bead.
- **Friction**:
  - A fragment is a struct with no surrounding: in `2+3@x−1` the fragments `2+3` and `x−1` are two unrelated roots, so a structs path only means something together with the fragment it's in. `rangeAt` and `nodeAround` cover the complete result only; finding a node in a fragment would need a fragment index beside the path.

### 2026-10-31 — Parsing fractions, radicals, scripts and decimals

- **Structs**: `Rational` with fraction and decimal style, `Apply` (`divide` with fraction style, `root`, `power`), `SymbolNode.subscript`, `children`
- **Task**: the beads → structs parselets for fraction, radical and script beads and for decimals (#156), with source ranges into slots
- **Affordances**:
  - `decimal(digits)` keeps `.5`, `30.` and `0.50` exactly as typed, and `parseDecimal` already accepted a point before or after the digits, so the decimal parselet is just "collect digits and one point".
  - `fraction(n, d)` keeps the unreduced parts, so `2/4` as a fraction bead stays `2/4`.
  - A subscript is a node on `SymbolNode`, so `x_{n+1}` needed nothing new, and `children` reaches it, so it gets a source range like any other node.
- **Friction**:
  - `rationalFromBigInts` throws for a zero denominator, so a fraction bead of `1` over `0` can't be a rational. The parselet has to check for zero before calling `fraction` and builds a division instead. Parsing must never throw, so every builder that can throw is a trap for parselets.
  - `sqrt(x)` is `root(x, 2)`, with a `2` nobody wrote. It has no beads, so `parseStructs` gives nodes like it the range of the node around them, and `nodeAround` never answers with one. A struct that holds written and implied parts alike makes the source map guess.
  - `x₁²` is `power(symbol("x", 1), 2)`: the subscripted symbol is built inside the script parselet and never returned on its own, so it too only borrows the power's range.
  - "Is this an integer?" means checking `kind`, `style.notation` and `style.grouped` together, since an integer and a fraction are the same kind and grouping is style.
- **Alternatives**: A `sqrt` operator, or an optional index on `root`, would leave nothing implied. A struct-level "plain integer" check (`isInteger(node)`) would save every parselet that needs one from reading style.

### 2026-11-01 — Implicit multiplication, unary minus and mixed numbers

- **Structs**: `Apply` (`multiply.implicit`, `negate`), `Rational` with integer, decimal, fraction and mixed style, `mixed`
- **Task**: the juxtaposition parselets for implicit products and mixed numbers, and the unary minus prefix parselet (#157): `2x`, `xy`, `-2x`, `-2²`, `3 − −2`, `3⅝`, `-3⅝`
- **Affordances**:
  - A negative number needs no new kind: `integer("-2")` and `decimal("-2.5")` keep the sign in the numerator and in `digits`, so "a minus directly on a number" is one rebuild of the same node with a `-` in front.
  - `mixed(whole, n, d)` already took a negative whole part as negating the whole number, which is exactly what `-3⅝` means, so unary minus on a mixed number is `mixed("-3", "5", "8")` with no arithmetic.
  - The fraction style keeps the numerator and denominator as written, so the mixed-number parselet checks "only digits, denominator not zero" on the strings it got from the fraction parselet, without seeing any beads.
  - Implicit products flatten like the other associative operators (`2xy` is one product of three factors), with the same "same operator, same style, associative in the `Context`" rule, now shared by infix and juxtaposition parselets.
- **Friction**:
  - Whether a number was written with a sign isn't recorded apart from its value: `integer(-2)` from `-2` and a `-2` from anywhere else look the same, so unary minus has to look at the bead after the sign (a digit or a point) to tell `-2` from `--2`. A sign in the style, or a numeral node, would make "written as a negative number" visible in the struct.
  - `-0` can't be a negative number: `integer("-0")` is plain `0`, so its sign is lost. Harmless for its value, but printing it back gives `0`.
  - A minus on a fraction bead is `negate(½)`, not a rational with numerator `-1`, because `fraction("-1", "2")` would record the minus as written inside the bar. The struct can't say "minus written outside a fraction bar" any other way.
- **Alternatives**: A `sign` field on `RationalStyle` (`"minus"`) would let `-½` be a negative rational that still prints with the minus outside the bar, and would let `-0` keep its sign.

### 2026-11-01 — Parsing brackets, commas, relations, matrices and systems

- **Structs**: `GroupedStyle`, `Tuple`, `Interval`, `FiniteSet`, `Relation`, `Matrix`, `System`
- **Task**: the beads → structs parselets for brackets, comma lists, relation chains, matrix beads and system beads (#158)
- **Affordances**:
  - `grouped` on every kind made brackets one line: whatever is between them comes back with its brackets as style, and `grouped` returns a new object, so `x` and `(x)` get separate source ranges for free.
  - A point being a grouped tuple meant `(1, 2)` needed no special case: the comma parselet builds a tuple and the brackets group it like anything else. Whether a comma extends a list is "is the left a tuple with no `grouped`?", so `(1, 2), 3` stays nested.
  - `Relation` holding parallel `operators` and `operands` arrays made chains trivial: a relation after an ungrouped relation appends to both, including chains that change direction (`1 < x > 0`).
  - An interval reuses the tuple's elements as `lower` and `upper`, so they keep their source ranges.
- **Friction**:
  - `grouped` can't nest. `((x))` and `{(1, 2)}` keep only the outer brackets, since `grouped` overwrites `style.grouped`, so a struct can't say what was typed and the inner range is unreachable from the result.
  - `{x}` is ambiguous between curly grouping and a one-element set. The parselet makes it grouping (as #158 asks) and only a comma list in braces a set, so a singleton set can't be typed with braces.
  - `{}` is `finiteSet()` with no style, while `FiniteSetStyle.notation` has a `"braces"` value that nothing builds. It's unclear whether `{}` should carry it.
  - `matrix()` throws on rows of different lengths and `chain()` on a bad alternation. Parsing must never throw, so the matrix parselet checks the rows first and the relation parselet builds the `Relation` object by hand.
  - `System` takes only relations, so a line such as `2` has no struct form at all; the parselet declines with a `notARelation` issue for the whole bead, since a decline can't point at just the slot.
- **Alternatives**: A list of brackets in `GroupedStyle` (`grouped: ["round", "round"]`) would keep `((x))` as written. A singleton-set option on the bracket parselet would cover `{x}` for set questions.

### 2026-11-01 — Parsing absolute value bars

- **Structs**: `Apply` (`abs`), `GroupedStyle`
- **Task**: the bar parselet for `|x|`, `|a|b|c|` and `||x|−|y||` (#159)
- **Affordances**:
  - `abs(x)` already existed as a unary operator, so the bar parselet is "parse what's between, then `abs` it", with nothing new in structs.
  - An absolute value is an `Apply` like any other, so `|a|·b·|c|` flattens into one implicit product with the same rule as `2xy`, with no special case.
- **Friction**:
  - Nothing records that an absolute value was written with bars rather than as `abs(x)`. The beads only write it one way, so it doesn't matter yet, but a text format that accepts both can't keep the difference without a style field (like `division` for `÷` and fraction bars).

### 2026-11-01 — Parsing letters, constants and functions

- **Structs**: `SymbolNode`, `Constant`, `Call` (`CallStyle.parentheses`), `Apply` (`power` with `power: "onFunction"`), `Context.functions`
- **Task**: the letter parselet: symbols, `π`/`e`/`i` and `∞`, function names with their scripts and arguments, and calls of symbols the context lists as functions (#160)
- **Affordances**:
  - `call.bare(fn, arg, base)` and `power.onFunction(call, exponent)` matched the parselet exactly: `sin²x` and `log₂ x` were each one line once the name, script and argument were read.
  - Making a logarithm's base its second argument (#152) meant `log₂(8)` and `log(8, 2)` come out the same with no special case: a comma list in the parentheses becomes the arguments, and a subscript base is appended.
  - `Context.functions` holding `SymbolNode`s let the parselet ask "is `f` a function here?" without anything else in the context, and a multi-letter name works the same way.
  - `constant(name)` returns a fresh object each call, so each constant gets its own source range (the shared `constants.*` objects would have shared one).
- **Friction**:
  - `grouped` returns a copy, so a parselet that gets `(x)` back can't recover the `x` that has a source range. For `sin(x)` and `f(x)` the letter parselet reads the parentheses itself instead of asking the bracket parselet, so the argument keeps its range.
  - The function inside a call (`constant("sin")`) has no range of its own: the name is read in the same parselet as the argument, and only parselet results get ranges. Nothing can point at just `sin` in `sin x`.
  - `Context.functions` lists symbols, so matching a listed `f` against a parsed one means comparing names and subscripts by hand. A subscripted function (`f₁(x)`) isn't recognized, because the subscript is read after the letter.
- **Alternatives**: A `range` the core records for any value a parselet names (not just its result) would give `sin` and a bare argument such as `2x` in `sin 2x` their own ranges.

### 2026-11-01 — Parsing the example strands end to end

- **Structs**: `Apply` (`plusMinus`, `factorial`, `divide` with fraction style, `root`), `Relation`, `System`, `SymbolNode` (subscripts), `Constant`
- **Task**: the realistic strands in input's example fixtures (the quadratic formula, a system, nested scripts and radicals) as end-to-end `parseStructs` cases, and the `±` and `!` parselets they showed were missing (#161)
- **Affordances**:
  - `plusMinus(a, b)` and `factorial(a)` already existed with the shapes an infix and a postfix parselet return, so each parselet was one line on top of the shared operator helper.
  - Writing the expected structs by hand was short: the quadratic formula is one nested expression of builders, and `multiply.implicit(integer(4), a, c)` matches how `4ac` reads.
- **Friction**:
  - `plusMinus` takes one or two arguments, so `±3` has a struct, but the parselets only read `±` between operands; a leading `±` (`x = ±3`) is `missingOperand`. Nothing in structs is in the way, only the choice of a prefix level.

### 2026-11-01 — Source maps for fragments

- **Structs**: `Node` (as fragments), `children`, `PathStep`
- **Task**: giving the nodes inside fragments source ranges (`rangeAt(path, root)`, and `nodeAround` searching fragments when there's no complete result), from the review of #150. This settles the friction in "Issues and fragments when beads don't parse" above.
- **Affordances**:
  - A structs path is relative to whatever node it starts from, so the source map needed no new kind of path: a path inside a fragment is an ordinary path, paired with the fragment's root node. `children` walks a fragment exactly as it walks a complete result.
- **Friction**:
  - A path alone doesn't say which root it's in, so `rangeAt` takes the root beside the path and `nodeAround` answers with it. Nodes are compared by identity to find the root, which only works because each fragment is its own object.

### 2026-11-01 — A helper for a logarithm's base

- **Structs**: `Call` (a logarithm's base as its second argument), `logBase`
- **Task**: removing the check "is this `log` called with a base?" that `toDebugString`, compute's `evaluate` and the playground's LaTeX printer each wrote out, from the review of #150
- **Affordances**:
  - Keeping the base as an ordinary argument meant the helper is one line, and nothing else about calls changed.
- **Friction**:
  - Because the base is positional, every consumer has to know that `log` with two arguments means "argument, then base", and three copies of that rule had appeared before anything named it. `logBase(call)` now names it; a `base` field on `Call` would make it impossible to miss, at the cost of a field only one function uses.

### 2026-11-01 — Unary ±, finite sets in braces, and implicit products binding tighter

- **Structs**: `Apply` (`plusMinus` with one argument, `multiply` with implicit style), `FiniteSet`, `GroupedStyle`
- **Task**: the owner's follow-ups on #150: a prefix `±`, a removable finite-set parselet, and implicit products binding tighter than written ones (`6÷2x` is 6÷(2x))
- **Affordances**:
  - `plusMinus(a)` already took one argument, so the prefix `±` parselet is unary minus without the negative-number case. This settles the `±` friction in "Parsing absolute value bars" above.
  - `{x}` as `finiteSet(x)` and as `grouped(x, "curly")` are both plain structs, so the choice between them is a choice of parselet, with nothing new in structs. This settles the `{x}` friction in the #158 entry above: with the finite-set parselet (the default), `{x}` is a one-element set; without it, braces are grouping.
  - Implicit and written products are both `multiply`, told apart only by style, so moving implicit products to their own binding power changed no struct: `2×3x` is now `multiply.times(2, multiply.implicit(3, x))` instead of `multiply.implicit(multiply.times(2, 3), x)`, and flattening still joins only products written the same way.
- **Friction**:
  - Unary `±` and unary minus build different shapes for the same idea (`plusMinus(x)` against `negate(x)`), as the `±3` entry above already notes, and a `±` never becomes part of a number the way a minus does, so `±2` is an `Apply` while `-2` is a rational.
  - A finite set of one tuple, `{(1, 2)}`, comes back as `finiteSet(grouped(tuple(…)))`, so the round grouping is the only thing telling it from `{1, 2}`; a set's elements and a tuple's elements can't both be written bare.

### 2026-11-05 — Parselets as plugins: unsupported beads and priority by plugin order

- **Structs**: none new; the `unsupported` issue, and every struct the default parselets build
- **Task**: splitting the default parselets into built-in plugins (#169): `defineUnsupportedBeadParselet(...types)` so the sums, integrals, limits and piecewise-functions plugins each bring their own unsupported parselet, and parselet priority set by plugin order (later plugins first) instead of one hand-ordered list. Checked (#164 review) that `defaults()`, whose order puts `greek` and `symbols` last for the help screen, gives the same struct, issues and fragments as the old `defaultParselets` for about 3,000 typed inputs, including every shorthand alone and in pairs.
- **Affordances**:
  - A bead structs has no kind for is declined as `unsupported` with nothing in structs, so a bead type's parselet can ship with its plugin before its struct exists, and turning the plugin off removes it.
  - The default parselets barely depend on their order: each starts on its own bead type or character (`∞`, a fraction bead, a bracket), so moving the infinity parselet ahead of the operator, bracket and fraction parselets changed no result. Order still matters within a plugin (decimal before integer, finite sets before other brackets, mixed numbers before plain numbers), and each plugin keeps those in its own list.
- **Friction**:
  - The unsupported issue doesn't say which bead type it was, only its range, so an app that wants to say "sums aren't supported yet" reads the bead at that range. A `beadType` on the issue would say it directly.
  - Priority across plugins is implicit in the plugin list: nothing records that a parselet relies on coming before another, so an equivalence check like the one above is the only guard when plugins are reordered.

### 2026-11-08 — Numeric evaluation, and a graphing calculator built on it

- **Structs**: `Rational`, `Approximate`, `SymbolNode`, `Constant`, `Apply`, `Call` (with `logBase`), `Lambda`, `Relation`
- **Task**: adding a public `evaluate(node, scope)` and `evaluationProblems(node, scope)` to compute, then building the graphing calculator example on them, with no math of its own: rows like `y = …`, `x = …`, `a = 2` and `f(x) = …`, read from the input's parse result.
- **Affordances**:
  - Every node kind maps directly onto a floating-point operation, so the evaluator is one switch over kinds and operator ids. Operators being ids in a registry, not kinds, meant one inner switch covered all of them.
  - `Lambda` made user-defined functions free: a row `f(x) = x² − 3` becomes `lambda([x], x² − 3)` in the scope, and calls of `f` evaluate its body with the parameter bound. No new struct was needed to hold a definition.
  - Exact exponents stay exact in the tree, so `(-8)^(1/3)` can be evaluated as the real cube root by looking at the exponent's denominator, which a float exponent would have lost.
  - A relation keeps its operands as plain nodes, so reading `y = expr` and `a = expr` is matching on the left operand's kind.
- **Friction**:
  - `SymbolNode` has no string key. The scope is keyed by name, with a subscript written as `name_` plus its debug string, which compute exposes as `scopeName`. Compute already had a private `keyOf` for the same job; structs may want one shared key for symbols.
  - Whether `f(x)` is a call depends on the parse context, but whether `f` is a function is what the row `f(x) = …` says. That's circular, so the calculator declares `f`, `g` and `h` as functions up front. A parse that reads `name(symbols) = …` as a function definition, or a "maybe a call" node, would remove the guess.
  - Reading a definition (`a = …`, `f(x) = …`) and `y = …` is done by matching shapes in the example app. A `definition` or `solveFor(relation, symbol)` in compute would move that out of the app and extend to `2y = x` and implicit curves, which can't be graphed now.
  - `±` gives two values, and `evaluate` has only one number to return, so it reports `±` as not a number.

### 2026-11-08 — Exact and floating-point evaluation as structs

- **Structs**: `Rational`, `Approximate` (`value`, `significantDigits`, scientific style), `Constant` (`infinity`), `Lambda`
- **Task**: replacing compute's `evaluate` (a JavaScript number) with `evaluateExact` (a `Rational`, on bigints) and `evaluateFloat` (an `Approximate`), plus `compileFloat` returning a plain-number function for graphs. This replaces the evaluation part of the entry "Numeric evaluation, and a graphing calculator built on it" above.
- **Affordances**:
  - `Rational` stores bigint strings in lowest terms, so the exact evaluator is compute's existing `Q` arithmetic with `qOf` and `toRational` at the edges. Values beyond floating point, such as 10²⁰ + 1, came free.
  - `Approximate` has the right shape for a float result: digits plus a significant-digit count, kept apart from exact rationals.
- **Friction**:
  - `Approximate` can't hold ±∞ or NaN, since its value must parse as a decimal. `evaluateFloat` returns the constant `infinity` (negated for −∞) and nothing for NaN, so a caller checks three shapes. An `Approximate` that allowed `"Infinity"` would make that one shape.
  - `Approximate.value` has to be a plain decimal, so a float like 1e21 is written out with 22 digits and its scientific style only records how it was written. A mantissa and exponent in the value would be more compact.
  - `toDebugString` prints an approximate number's raw `value` and ignores `significantDigits` and its scientific style, so `evaluateFloat(sin(π/6))` shows as `0.49999999999999994` in the graphing calculator. Apps need a printer that rounds to the significant digits.
  - The scope gives plain numbers, so `evaluateExact` reads them back from their shortest decimal (0.1 is 1/10). A scope of `Rational` nodes would be exact without that guess.

### 2026-11-08 — evaluateExact falls back to an approximate value

- **Structs**: `Rational`, `Approximate`
- **Task**: making `evaluateExact` return an `Approximate` (from `evaluateFloat`) when a value is irrational or too large to work out exactly, instead of nothing. This updates the entry "Exact and floating-point evaluation as structs" above.
- **Affordances**:
  - Exact and approximate numbers are different kinds, so a caller tells "exactly 1/3" from "about 1.414" by `kind` alone. The graphing calculator writes `=` or `≈` with no other check.
- **Friction**:
  - Exactness is decided by the expression, not the value: `a·a` with `a = √2` comes back as an approximate `2.0000000000000004`, because the evaluator can't see that √2·√2 is rational. A struct for exact irrationals (or a simplifier that runs first) would be needed to get 2.

### 2026-11-08 — evaluateFloat returns a number again

- **Structs**: `Approximate`
- **Task**: making `evaluateFloat` return a JavaScript number instead of a struct, at the owner's request. `evaluateExact` still returns an `Approximate` for an irrational value, built from that number. This updates the entry "Exact and floating-point evaluation as structs" above.
- **Affordances**:
  - With the struct only on `evaluateExact`'s side, the ±∞ friction noted above goes away for `evaluateFloat`: a number holds ±Infinity and NaN itself. `evaluateExact` returns nothing for a value that isn't finite, so it has two shapes (`Rational` or `Approximate`) plus nothing.

### 2026-11-08 — Solving for a variable, and graphing implicit equations

- **Structs**: `Relation`, `Apply` (`plusMinus`, `root`, `divide`), `SymbolNode`
- **Task**: adding `solveFor(equation, variable)` to compute for equations linear or quadratic in the variable, isolating it, taking a square root, or using the quadratic formula, and drawing every equation the graphing calculator can solve for y or x. This answers the `solveFor` wish in the entry "Numeric evaluation, and a graphing calculator built on it" above.
- **Affordances**:
  - A `Relation` keeps its two sides as plain nodes, so reading `left − right` as one polynomial is one subtraction in compute's polynomial view.
  - The `plusMinus` operator let a quadratic's answer be one equation, `y = ±√(16 − x²)`. Splitting it into two values is a walk that swaps the one `plusMinus` for `add` or `subtract`.
  - Compute's private monomials (a coefficient plus factors with integer exponents, anything else an opaque atom) already covered reading a polynomial in y whose coefficients are polynomials in everything else. `x + 1` in `(x + 1)y` and `sin x` in `y·sin x` are both factors that don't contain y. "y is inside `sin y`" turned out to be the check that an atom's free symbols include y.
- **Friction**:
  - `±` has no value in the evaluators, so anything that checks or draws `y = ±…` first splits it in two. The solver returns `solutions` beside the solved equation, `solved`, for that reason. The equation and the list of values hold the same answer two ways.
  - A solution's form is decided by the solver, not by simplification. `(y − 1)² = x` gives `y = (2 ± √(4x))/2`, not `1 ± √x`, because nothing in compute simplifies roots or cancels a number out of a sum over it. When the root is exact, the solver works the two values out as polynomials (`x − 1` and `−x − 1`), but the `±` form in `solved` stays unsimplified.
  - Dividing by an expression with y in it, as in `y/x = 2`, makes y an opaque atom (a quotient with a non-number denominator), so it reports "y is inside y/x" even though the equation is linear in y. Monomials with negative exponents, or multiplying through by denominators first, would cover it.
  - A coefficient like `x` in `xy = 1` can be zero for some x. The solver divides anyway (`y = 1/x`), which is right for graphing but drops the condition that x ≠ 0. A solved form with conditions isn't representable yet. `System` or a set-builder could carry them.

### 2026-11-08 — Compute without traces

- **Structs**: `Node`, `Apply` (sums, products, powers, `negate`), `Rational`, `Relation`, `PathStep`, `children`, `replaceAt`, `nodeAt`
- **Task**: removing traces (steps, substeps, highlights, rule ids, descriptions) from compute at the owner's request, and redesigning what traces had shaped. Operations now return a node. The public rule engine (`defineRule`, `applyRule`, `applyUntilDone`, `findMatches`, `andThen`, `describeStep`) is gone, and factoring methods are plain functions from a polynomial to its factored form or undefined. Entries about the trace engine and nested products after factoring were removed, since neither applies any more.
- **Affordances**:
  - Immutable nodes with identity made "nothing to do" free to express: an operation gives back the same object, and a walker that rebuilds only changed paths (`children` plus `replaceAt`) keeps every untouched subtree's identity without any bookkeeping.
  - The private polynomial view (monomials over atoms) carried far more once steps were gone. `expand` reads a whole polynomial expression as a polynomial and writes it back once, instead of distributing two factors at a time and tidying each partial product as a step. `solveFor` reads the coefficients straight off `left − right`, with no swapping, subtracting, expanding and collecting first. Both are simpler and faster: expanding (x + 1)²⁰ went from about 13 ms to 0.3 ms.
  - Factoring completely now reads each method's result as a sign and a list of factors with exponents, factors each sum again, and builds one flat product. The ~60 lines of splicing products and remapping highlight paths are gone, and a factored power's base factors too: `x⁴ − 2x² + 1 → (x − 1)²(x + 1)²`.
- **Friction**:
  - Without a parent pointer in nodes, "is this sum a piece of a longer one?" still needs the parent from the walk. The walker passes it, so this is contained, but a `parent` lookup or a flattened n-ary sum would remove the concept of a "whole sum" altogether.
  - Writing `-x(x + 1)` as `negate(multiply(x, (x + 1)))` is the natural tree (the same as `-xy` for a monomial), but `toDebugString` prints it as `-(x(x + 1))`. Traces had pushed the minus onto the first factor so a highlight could point at the GCF. The printer's parentheses are a debugging quirk, but tests read through them.
  - Operations that return a node can't say _which_ parts changed. That was a trace's job, and an app wanting "what did expand touch?" now has to diff the trees. Identity makes the diff cheap (an unchanged subtree is the same object), but there is no API for it.

### 2026-11-08 — Testing whether a relation holds

- **Structs**: `Relation` (`operators`, `operands`), `System`
- **Task**: adding `holds(node, scope)` to compute, which says whether an equation or inequality is true once its symbols have values, as a first step toward graphing inequalities. It's a separate function rather than a relation case in `evaluateFloat` or `evaluateExact`, since those return a number and would have to return a boolean too.
- **Affordances**:
  - A `Relation` is a chain of operands with one operator between each pair, so `1 < x ≤ 3` and `y > x²` are the same code: evaluate every operand once, then check each operator against its neighbours. Equations and inequalities needed no separate cases, and neither did chains.
  - The operators are a closed union (`eq`, `ne`, `lt`, `le`, `gt`, `ge`), so a `Record<RelationOperator, …>` covers every one and the type checker catches a new one.
  - `System` holding a list of relations made "every relation holds" a loop over `holds`.
- **Friction**:
  - The private `exactValue` (bigint rationals) is what makes `0.1 + 0.2 = 0.3` hold, but it gives up on any irrational side, so `(√2)² = 2` falls back to floats and needs a tolerance. The tolerance makes `10⁻¹³ = 0` hold too. An exact irrational struct, as wished for under "evaluateExact falls back to an approximate value", would let more equations be decided exactly.
  - `∞` has a float value but no exact one, and `holds` follows `evaluateExact` in treating it as having no value, so `∞ > 5` is unknown. Comparisons with ∞ would need the extended reals in the exact evaluator.
  - The `and`, `or` and `not` operators are `Apply` nodes, not relations, so `x > 0 and y < 1` isn't something `holds` accepts. Logical connectives as their own kind, or `holds` reading those operators, would cover it.

### 2026-11-08 — Graphing inequalities from their boundaries

- **Structs**: `Relation` (`operators`, `operands`), `Apply`, `SymbolNode`
- **Task**: shading inequalities in the graphing calculator. Compute gained `compileFloat(node, scope, ["x", "y"])`, a compiled function of several variables, and `compileHolds`, a compiled test of a relation. The calculator makes each link of an inequality's chain an equation, solves it with `solveFor` for its boundary curves, and on each column of pixels tests one point between each pair of boundaries with `compileHolds`. Inequalities aren't solved symbolically. This follows the entry "Testing whether a relation holds" above.
- **Affordances**:
  - A `Relation` keeps its operators apart from its operands, so turning `1 < x ≤ 3` into the boundary equations `1 = x` and `x = 3` is `eq(operands[i], operands[i + 1])` for each operator. Each link's operator says on its own whether its boundary is dashed.
  - Because `solveFor` takes any `Node`, the boundary equations needed no new solver, and the side to shade comes from testing points. `xy > 1` is shaded correctly on both sides of x = 0 without any sign analysis, which a symbolic solve would have had to do with case splits that structs can't represent yet.
- **Friction**:
  - Every link of a chain has to solve for the same variable, so `x < 2 < y` (one link with only x, one with only y) can't be drawn. A boundary that's a vertical line when the rest run along x would need a curve along y in the same region.
  - A chain's boundaries are drawn whole, so in `x < y < 2` the line y = x also shows where it doesn't border the region. Clipping a boundary to the region would mean testing the relation along the curve.
  - `compileFloat`'s one-variable form passes values through an array internally now. The single-variable function reuses one array so graphs still allocate nothing per point, but the internal `Compiled` type is less obvious than `(value) => number` was.

### 2026-11-08 — Drawing an inequality's boundary by testing it

- **Structs**: `Relation`
- **Task**: fixing `y < x < y`, which drew a dashed y = x though it holds nowhere. A boundary is now styled by testing the relation with `compileHolds` on the curve and a pixel and a half to each side of it: solid where it holds on the curve, dashed where it holds only beside it, and not drawn otherwise. This replaces styling by operator (dashed for <, > and ≠), and fixes the friction "A chain's boundaries are drawn whole" in the entry "Graphing inequalities from their boundaries" above.
- **Affordances**:
  - Passing the whole `Relation` along with each boundary curve, rather than a dashed flag taken from its operator, let one test cover every case: an empty chain draws nothing, `y ≤ x ≤ y` draws a solid line with no shading, and in `x < y < 2` each boundary stops where the region does. No case looks at the operators.
- **Friction**:
  - Testing a pixel and a half beside the curve is a numerical guess. A region thinner than that beside a boundary would be missed. Knowing which side of a solved boundary each link's inequality lies on would need inequality solving with sign conditions, which structs can't represent yet.

### 2026-11-09 — Restrictions and special points for graphing

- **Structs**: `Relation`, `Apply`, `Call`, `Lambda`, `SymbolNode`, `Rational`
- **Task**: making the graphing calculator draw √x from exactly (0, 0), 1/x off the top and bottom of the graph at any zoom, and a hole in x²/x. Compute gained `restrictions` (the conditions an expression puts on a variable, as relations), `specialPoints` (each restriction's boundary solved with `solveFor`, then sorted into holes, poles, jumps, edges and isolated points by the values just beside it), and `compileCurve`, which samples a curve in pieces cut at those points, with a numeric search for poles and edges it couldn't solve.
- **Affordances**:
  - Writing restrictions as `Relation`s (`x ≠ 0`, `x ≥ 0`, `−1 ≤ x ≤ 1`) meant no new type, and each link's boundary is `eq(operands[i], operands[i + 1])`, the same move the inequality boundaries use. `solveFor` took them as they were, including ones with a parameter, such as `x − a ≠ 0`, solved to `x = a` and then valued from the scope.
  - `equals` made each restriction appear once, so `1/x + 2/x` gives `x ≠ 0` once.
  - `Lambda` keeping its params as symbols made writing a function's body out in terms of its argument a map from param name to argument node, so restrictions inside `f(2x)` with `f(t) = 1/t` come out as `2x ≠ 0`.
- **Friction**:
  - Whether a power is real for a negative base depends on how its exponent is written, not just its value: a `Rational` exponent with an odd denominator is real there, but `1 ÷ 3` written as a division is not, because that's how `compileFloat` evaluates it. The restriction has to inspect the node's kind to agree, so `x^(1/3)` typed as a fraction can have a different domain from one that parsed as a `Rational`. A rule that reads the exponent's exact value would be simpler, but would disagree with `compileFloat`.
  - Restrictions built with `ne(b, 0)` hold an integer 0 with `notation: "integer"`, while `integer(0)` has no style, so `toEqual` in tests sees them as different. Two ways to build the same number with different styles is easy to trip over.
  - `cos x ≠ 0` under `tan x` can't be solved, so its poles are left to sampling. The struct for its solutions already exists: `setBuilder(add(divide(pi, 2), multiply("k", pi)), [["k", constants.integers]])` is `{π/2 + kπ | k ∈ ℤ}`. What's missing is in compute: `solveFor` returns a list of values, not a set, and nothing lists a set-builder's elements between two bounds, which a graph would need to cut a curve at each one.
  - There's no struct for a limit or a one-sided value, so special points carry plain floats (`left`, `right`, `value`) beside the exact location node. Limits found exactly, such as 2 for (x² − 1)/(x − 1) at 1, would need a way to cancel common factors in a quotient, which `factor` gets close to.

### 2026-11-09 — Periodic solutions as set-builders

- **Structs**: `SetBuilder` (`element`, `bindings`, `conditions`), `Binding`, `FiniteSet`, `Apply` (`union`), the `integers` constant
- **Task**: finding the holes in sin x / sin x, the asymptotes of ln|cos x| and the ends of √(sin x)'s arcs, which sampling missed. Compute gained `solveSet`, which solves an equation as a set: a finite set for what `solveFor` solves, and set-builders over the integers for `sin u = c`, `cos u = c` and `tan u = c`, with `|u| = 0`, `√u = 0`, `uⁿ = 0` and products equal to 0 reduced first. `elementsBetween` lists a set's elements in a range. `specialPoints` and `compileCurve` now solve restriction boundaries with these, so they list special points per range. This follows the entry "Restrictions and special points for graphing" above, whose friction about periodic solutions was corrected there to say the struct already existed.
- **Affordances**:
  - `setBuilder(add(divide(pi, 2), multiply("k", pi)), [["k", constants.integers]])` held `{π/2 + kπ | k ∈ ℤ}` with no new struct. A binding's optional `domain` was exactly the place to say k is an integer.
  - Because the element is an ordinary node with k as a free symbol, `solveFor` produced it: solving `x = π/2 + kπ` (or `2x = kπ`) for x treats k as one more parameter. Listing elements is evaluating the element with k in the scope, and an exact element is the element with k replaced by an integer via `mapNodes`.
  - `union` as an `Apply` over sets let several families (the two of `sin x = ½`) and finite sets from a product's factors combine with no special case.
- **Friction**:
  - Nothing in a set-builder says its element is evenly spaced in k, so `elementsBetween` checks numerically, evaluating at k = 0, 1 and 2. `{±√(kπ) | k ∈ ℤ}` (from `sin x² = 0`) is valid but can't be listed this way. It also needs the condition k ≥ 0 to be right, which `solveSet` doesn't add; it's left unsolved instead.
  - A set can list an element twice, for `x sin x = 0` (0 from both factors) or a union of overlapping families, so `elementsBetween` sorts and drops repeats by value. A canonical union, or `finiteSet` keeping its elements distinct, would remove that step.
  - The integer has to be named so it doesn't clash with the equation's symbols, including an app's slider named k. Choosing `k`, then `k₁`, `k₂` from the equation's free symbols works, but a binding that can't be captured (a fresh, nameless variable) would be sturdier.
  - There's no struct for "every real except these", so a restriction's boundary set doesn't say on its own whether its points are in the domain. That comes from the relation's operator (`≤` and `≥` include their boundary), carried beside the set.

### 2026-11-09 — Showing solution sets in the playground

- **Structs**: `SetBuilder`, `Apply` (`union`), `Relation`
- **Task**: adding playground cards for `solveSet`, `elementsBetween`, `restrictions`, `specialPoints` and `compileCurve`. Seeing the output drawn showed two rough edges, both now fixed in compute: elements listed with k put in read `π/2 + −2·π`, and √x's first sampled point was 2.7 × 10⁻²⁰, not 0. This follows the entry "Periodic solutions as set-builders" above.
- **Affordances**:
  - The playground's LaTeX printer already drew `setBuilder`, `union` and the `integers` constant, so `{π/2 + kπ | k ∈ ℤ}` showed correctly with no change to the app.
  - An element with k put in is an ordinary node, so `simplifyArithmetic` then `combineLikeTerms` turned `π/2 + −2·π` into `−3/2 π` with no new code.
- **Friction**:
  - `arcsin(½)` stays as written in `sin x = ½`'s solutions. Knowing the exact values of inverse trig functions at ½, √2/2 and √3/2 would give π/6, and would need `evaluateExact` or a simplifying operation to recognise those radicals.
  - `simplifyArithmetic` leaves `π/2` as a division while `combineLikeTerms` writes `3/2 π` as a coefficient, so neighbouring elements in one list print in two styles.

### 2026-11-10 — Adding derivatives and limits

- **Structs**: new `Derivative`, `FunctionDerivative` and `Limit` kinds; `Lambda`, `SetBuilder` (as binders); new `substitute` and `substituteAll`
- **Task**: representing derivatives and limits ahead of `differentiate` and `limit` in compute. We chose new kinds over `apply` operators, since an operator's arguments are all operands to every generic walk, and the variable of d/dx or lim isn't one. A derivative lists one variable per differentiation (`[x, x]` for d²/dx², `[x, y]` for a mixed partial), with notation as style; f′ is its own kind, a function, since f′(2x) is not d/dx f(2x); a limit binds its variable and carries its side as data. No symbolic order and no two-variable limits for now. An "evaluated at" node, f′(x)|ₓ₌₃ or [F(x)] from a to b, was considered and left until that notation is parsed.
- **Affordances**:
  - `children`, `freeSymbols` and the debug printer each needed one case per kind and nothing else; `equals`, `identical`, `mapNodes`, `replaceAt` and `visit` worked on the new kinds unchanged, since they go through `children`.
  - Unknown kinds in compute (`compileFloat`, `evaluationProblems`, `exactValue`) already fall through to "no value", so adding kinds broke nothing there; only the playground's LaTeX printer had an exhaustive switch.
  - A list of variables made the order, repeated differentiation and mixed partials one field, and printing `dx^2 dy` is grouping runs of the list.
- **Friction**:
  - A derivative is neither a binder nor an ordinary node: its variables are free, since its value depends on them, but nothing can be put in for them before differentiating. No existing idea in structs covered that. `substitute` now throws there, but every package that replaced symbols with `mapNodes` (compute's `inline`, used by `restrictions`, and the playground's mapNodes card) would silently get d/d(2x) or d/dx 9. Compute's `inline` should move to `substitute`, and differentiate first, once `differentiate` exists.
  - Substituting under binders needed renaming to avoid capture (`a ↦ x` in `x ↦ x + a`), which no helper did before. Renaming picks a numbered subscript, so `x` becomes `x₁`; a symbol with a subscript already can't be told apart from an indexed one by name alone.
  - A set-builder's element and conditions share its bindings, but are separate fields, so `substitute` wraps them in a tuple to treat them as one body. A single `body` field on binders would make them walk alike.
  - Prime and dot notation don't name their variable, so a derivative built from `y′` needs one filled in by whoever builds it; the struct can't record "unnamed, taken from the context".

### 2026-11-10 — Cancelling common factors

- **Structs**: `Apply` (`divide`, `multiply`, `power`, `negate`), `Rational`
- **Task**: adding `cancel` to compute, which factors each side of a fraction completely with `factor` and divides out common factors and numbers, as the first step toward limits and tidy derivatives.
- **Affordances**:
  - Because `factor` returns an ordinary node, reading a side as a number times powers of factors was a short walk over `negate`, `multiply` and `power`, the same shape `factor` reads its own methods' results in.
  - The polynomial view gave each factor a canonical form for free: `polynomialOf` combined and sorted, then flipped to lead with a positive coefficient, matches `x − 1` with `1 − x` and `(x + 1)` with `x + 1` however each was written or grouped.
  - Keeping the original `divide` node and replacing only its `args` kept its style (a fraction stays a fraction, a slash a slash) with no style code.
- **Friction**:
  - A factor taken out of a product keeps the round brackets it was written with, so a lone `(x + 1)` left as a whole numerator printed with brackets. `cancel` strips `grouped` from a side that's one factor. Grouping being style on the node, rather than something a parent adds when it needs it, means every operation that moves a node out of a product has to think about it.
  - A sign can end up outside a fraction (`−(1/(1 − x))`), on its numerator (`−1/(1 − x)`), or be absorbed by flipping a factor (`1/(x − 1)`). All are the same value and structs has no preferred form, so `cancel` picks the numerator. A teacher may want the last.
  - Only `divide` nodes are fractions here. `x · x⁻¹` and `x · (1/x)` are the same value but aren't read as fractions, so they don't cancel. A single representation of a quotient (a product with negative powers, say) would make these one case, at the cost of keeping how a fraction was written as style.

### 2026-11-10 — Differentiating

- **Structs**: `Derivative`, `FunctionDerivative`, `Lambda`, `Call`, `Relation`, `Apply`; `substitute`
- **Task**: adding `differentiate` to compute: the derivative in a variable by the rules, carrying out derivatives written in a tree, and evaluating them in `compileFloat`, `evaluateExact` and `evaluationProblems`. Compute's `inline` (behind `restrictions`) moved to `substitute`, carrying out a function body's derivatives before putting its arguments in, which fixes the friction "every package that replaced symbols with mapNodes" in the entry "Adding derivatives and limits" above.
- **Affordances**:
  - `FunctionDerivative` paid off at once: the chain rule on a function with no definition gives `f′(u)·u′` as an ordinary call, `f′(u)` differentiated again raises its order, and a defined function's derivative is carried out by differentiating its lambda body. No unevaluated "derivative of a call" was needed.
  - A derivative's list of variables made "differentiate again" appending one: `dy/dx` differentiated in x is `d²y/dx²`, and implicit differentiation of `x² + y² = 25` gives `2x + 2y dy/dx = 0` with `dy/dx` as a real node, ready to be solved for once `solveFor` accepts a non-symbol unknown.
  - `substitute` refusing to reach inside a derivative's variable caught the order of operations: `inline` must carry out `d/dt t³` before putting 2x in for t, and the throw makes forgetting that loud rather than wrong.
  - Relations differentiating side by side was one case, because a relation's operands are just nodes.
- **Friction**:
  - The rules produce ugly trees (`cos(x²) · (2 · x^1)`), and no struct says which of several equal forms to prefer. Small constructors that fold numbers, drop zeros and ones, reduce numbers across a fraction, order factors (numbers, symbols, sums, then calls) and put a sign on the numerator did most of the work, with `simplifyArithmetic` and `combineLikeTerms` after. Factor order is a guess at textbook style: `2x cos(x²)` and `x² cos x`, not `cos(x²) 2x`.
  - Grouping as style on a node keeps leaking: a sum built as a factor carries round brackets into a fraction's numerator, so the quotient rule drew \frac{(x² − 2x − 1)}{…} until the constructor stripped them. The same fix is in `cancel`.
  - `x²/x` differentiates to `x²/x²`, which is honest for an expression with no value at 0, but most people want `1`. Whether to cancel is a domain question structs can't record: a result with "x ≠ 0" attached would let `cancel` be safe.
  - `solveFor` takes a symbol, so `2x + 2y dy/dx = 0` can't be solved for `dy/dx` yet. Letting any node stand as the unknown, compared with `equals`, would finish implicit differentiation.

### 2026-11-10 — Finding limits

- **Structs**: `Limit`, `Approximate`, `Constant` (`infinity`), `Apply`, `Call`; `substitute`
- **Task**: adding `findLimit` to compute: one- and two-sided limits at a point or ±∞, by the algebra of limits with cancelling and L'Hôpital's rule, a numeric estimate as the last resort, and evaluating a written `limit` in `compileFloat`, `evaluateExact` and `evaluationProblems`. `specialPoints` now finds a hole's or jump's limits exactly where it can. Getting `sin x / x` → 1 exactly also needed `evaluateExact` to know sin, cos and tan at rational multiples of π, e⁰, ln 1 and log_b bᵏ.
- **Affordances**:
  - `constants.infinity` and its negation were enough to give ±∞ as a value, so a limit of 1/x² at 0 is an ordinary node, `∞`, with nothing new in structs. Results that aren't values (sides differ, oscillates, no value on a side) went in compute's return type, beside the value, as planned.
  - The `Approximate` kind made "estimated" honest for free: a limit from numbers is an approximate number with six significant digits, never mistaken for an exact one, and a test can tell them apart by kind.
  - `Limit` binding its variable meant compiling `lim_{t→x} t²` needed only the point's free symbols to decide whether it can be found once or must be found at each x.
- **Friction**:
  - An approximate 0 and an exact 0 print the same in a debug string, so a test that compared text passed for an estimate it should have caught. The tests now mark estimates; a printer that showed approximation would have made that unnecessary.
  - The rules rewrite trees (0·∞ as 0/(1/∞), (a/b)/(c/d) as ad/(bc), |u| as ±u on a side), and two rewrites undid each other, which looped until a depth limit after 13 seconds. Keying a memo on `JSON.stringify` of a node works but is a stand-in for a structural hash structs doesn't offer.
  - Bringing nested fractions into one, and taking a dominant term out of ∞ − ∞, are both "rearrange without changing the value" moves the polynomial view can't express, since anything with 1/x in it is an atom there. A rational-function view, numerator and denominator as polynomials, would make both one step.
  - There's no struct for "every value from −1 to 1, again and again", so oscillation is a problem kind; a bounded-but-undetermined value lives only inside the algorithm.

### 2026-11-14 — Hyperbolic functions, and function names that aren't constants

- **Structs**: `Constant` (`ConstantName`), `Call`, `SymbolNode`; `constants`, `call.bare`, `power.onFunction`
- **Task**: keeping what the input reads aloud in step with what it parses. The input could read `sinh` as "hyperbolic sine" while the name parselet parsed it as sin(h·x), because a function name could only become a known constant, and `sinh` wasn't one. Added `sinh`, `cosh`, `tanh`, `sech`, `csch` and `coth` to `ConstantName`, with compute's float values, exact values at 0, derivatives and limits. The name parselet now takes its function names as an option, and a name that isn't a known constant parses as a call on a symbol of that name: `lcm(4, 6)` is `call(symbol("lcm"), 4, 6)`.
- **Affordances**:
  - A new constant is a few lines in each of compute's switches, and the `Record<ConstantName, …>` in `print.ts` and the `constants` table made the compiler point at every place that needed one.
  - A call on a symbol was already a valid struct, and compute already treats one honestly: `differentiate` gives `f′(u)·u′`, `evaluateExact` looks the symbol up in the scope, and `findLimit` says it can't tell. So an unknown function name needed no new kind.
- **Friction**:
  - Which functions exist is decided in three places: `ConstantName` in structs, the `functionNames` list in strands, and the spoken names in the input. The strands list can't be derived from `ConstantName` (a union type has no runtime values), so it's kept in step by `satisfies` and a test, not by construction.
  - A function name parsed as a symbol and a symbol listed in the `Context`'s `functions` are both "a symbol that's a function", but they're declared in different places and parse differently: a function name takes an argument without parentheses (`lcm x`), and a context function only with them (`f(x)`). One declaration of "names that are functions" in the context would remove the split.
  - Compute's `evaluate` gives a call on an unknown symbol a made-up value from a hash of its name, so an app that adds `lcm` gets numbers that look real but mean nothing. A failure, as `evaluateExact` gives, would be more honest.

### 2026-11-14 — `∞` and `π` as constant characters in the name parselet

- **Structs**: `Constant` (`pi`, `infinity`)
- **Task**: folding `infinityParselet` into the name parselet, so `π` and `∞` are both characters that name a constant, and renaming the parselet's options to `constants`, `symbols` and `functions`.
- **Affordances**:
  - A constant is a plain node built from its name, so a table from character to `ConstantName` was all `∞` needed beside `π`.
- **Friction**:
  - Parse results are tracked by node, so each parse has to build a fresh constant rather than share one node per character. Nothing in structs says whether a node may be shared; an immutable node that can appear twice in a tree would make tables like this one simpler.

### 2026-11-14 — A math explorer that asks every question of one entry

- **Structs**: every kind the parser gives (`Relation`, `Apply`, `Rational`, `Approximate`, `FiniteSet`, `SetBuilder`, `Call`, `Limit`, `Derivative`); `freeSymbols`, `equals`, `toDebugString`
- **Task**: the `explorer` example app, which parses one entry and shows everything compute can say about it: its value, alternate forms from each operation, domain, roots, derivatives, critical and special points, end behavior, a plot, and for an equation its solutions, each put back in with `holds`. The work runs in a Web Worker, one section at a time.
- **Affordances**:
  - Structs are plain data, so a parsed node crossed into a worker with `postMessage` as it was, bigints and all, with no serializer. That's what let the app keep typing responsive: a slow analysis runs off the main thread and is thrown away when the entry changes.
  - Asking every question needed only the node's `kind` and `freeSymbols`: one switch decides whether it's a number, an expression in one variable, an equation, an inequality, a limit or a derivative. The variables to solve and differentiate for came straight from `freeSymbols`, with the bound variable of a limit already left out.
  - `equals` made "skip a form that changed nothing" one call, beside compute giving back the same node where it did nothing.
  - `SetBuilder` and `elementsBetween` meant `cos x = 1/2` lists its six solutions between −10 and 10 with no special casing in the app, and `SpecialPoint` came with each side's limit ready to show.
- **Friction**:
  - There's no printer meant for users. Every answer is shown with `toDebugString`, whose `x^2`, `root(x, 2)` and `2 * k * π` read as debug output; the app swaps hyphens for minus signs and nothing more. A struct-to-strand (or struct-to-text) printer would let results be shown as math, in the same look as the input.
  - An `Approximate` prints all the digits it holds (`0.45464871341284085`) although `evaluateExact` says it keeps at most 15 significant ones, so the app reformats approximate values from their float.
  - Solving stops at what `solveFor` reads as a polynomial of degree 2 or less in the variable. `x³ − 8 = 0` isn't solved though `factor` gives `(x − 2)(x² + 2x + 4)` and `solveSet` already solves a product equal to 0; and `1/(x − 2) = 0` and `(x² − 1)/(x − 1) = 0` say the variable is "inside" a fraction. Solving rational equations and factoring before giving up would both live in `solveSet`.
  - `arccos(1/2)` stays as written in a solution set rather than becoming `π/3`: compute has exact values of `sin` and `cos` at some angles but not of their inverses at those values.
  - There's no inequality solving, so an inequality gets only its boundary (each link solved as an equation). A solution set as intervals, built from the boundary and `holds` between, would belong in compute beside `solveSet`.

### 2026-11-16 — Letter constants move into the `Context`

- **Structs**: `Context`, `Constant` (`e`, `i`), `Symbol`
- **Task**: moving the name parselet's `constants` option (which of `e` and `i` are constants) out of the grammar and into the structs `Context` as `constants`, with `isLetterConstant`, after the grammar was separated from the input's plugins (input ADR 0031).
- **Affordances**:
  - The `Context` was already "what symbols mean, beside the tree", and the parser already received it, so the new field needed no new plumbing: the name parselet reads `reader.context`, and the input's parse cache is already keyed by context.
  - `variables` and `functions` already declare what a letter is, so "a declared letter is never a constant" fell out of data the `Context` already held: `{ variables: [{ symbol: symbol("i") }] }` makes `i` a variable with no second setting to keep in step.
  - The tree records the outcome (`constant("e")` or `symbol("e")`), so compute and check needed no change: they never see the context's `constants`, only what the parser built from them.
- **Friction**:
  - A `Constant` is documented as "a name with a fixed meaning that no context can rebind", yet for `e` and `i` the context now decides whether a constant is built at all. That's consistent (the decision is made once, at parse time, and the tree is then fixed), but it's a second kind of context dependence beside symbols' and worth naming if more letter constants appear.
  - "Functions" now means two things in two places: the grammar's function names (`sin`, `lcm`, written without parentheses, deciding how letters group) and the `Context`'s `functions` (`f`, called only with parentheses). They can't simply merge, since the input's run readers need the grammar's list to find names; a merge would need readers to see the context too.

### 2026-11-16 — `i` is a letter constant by default

- **Structs**: `Context` (`constants`), `Constant` (`i`)
- **Task**: making the imaginary unit a default letter constant (`defaultLetterConstants` is `["e", "i"]`), so complex-number problems such as "write (3 + 5i)(4 + 3i) in a + bi form" parse without a context.
- **Affordances**:
  - The override rule paid off at once: the two example strands that use `i` as an index (a sum's index and `z_i`) keep it a symbol by declaring it in `variables`, with no new setting.
- **Friction**:
  - An index is the common use of `i` that a default can't see: `z_i` and a sum's `i` now become the imaginary unit unless the context declares `i`. The `Context`'s `indexed` field says which names take subscripts as indices, but nothing says "this letter is an index", so a sum's bound variable has no way to shadow the constant on its own; once sums parse, their bound variable should.
  - Compute has no rules for `constant("i")` yet: no complex arithmetic, so `i²` doesn't become −1 and an equation with `i` in it can't be solved for anything that involves it.

### 2026-11-21 — The xth root of x, and zeroth roots

- **Structs**: `Apply` (`root`, `power`), `Relation`, `FiniteSet` (the empty set)
- **Task**: fixing `ˣ√x` in the graphing calculator and explorer. `restrictions` said it needed x ≥ 0, `realRoot` gave 0 for a zeroth root, the curve read x = 0 as a pole, and `solveSet` gave {0} as its root.
- **Affordances**:
  - A root with its index as a node, not a number, meant every consumer could ask "is the variable in the index?" with `freeSymbols`, and a variable index was then handled exactly as a power with the variable in its exponent: x > 0.
  - Keeping `root` apart from `power(a, 1/b)` let the zeroth root be caught where it starts (the index is 0) rather than as a division by zero inside an exponent.
- **Friction**:
  - `root` and `power` each needed their own copy of the same domain logic in `restrictions`, `realRoot` and `solveSet`, and they had drifted apart: a negative index was treated as an even root (x ≥ 0) though it needs x > 0, and `solveSet` solved `ⁿ√u = 0` as `u = 0` for any index while it checked the exponent's sign for `uⁿ = 0`. Treating `ⁿ√a` as `a^(1/n)` everywhere in compute would remove the copy, at the cost of losing "an odd root of a negative is negative", which `power` only keeps for exponents written as a rational with an odd denominator.
  - The float evaluation and the restrictions can disagree in ways the curve treats as real: `(−0.0001)^(1/−0.0001)` is `(−0.0001)^(−10000)` in floating point, a huge positive number, so the left limit at 0 read as ∞. `realRoot` now gives no value for any negative radicand unless the index is an odd integer, matching `restrictions`. Values at negative odd integers (`ˣ√x` at −1 is −1) remain, as with `xˣ`.

### 2026-11-21 — Dense branches of a negative base to a variable power

- **Structs**: `Apply` (`power`, `root`, `abs`, `negate`), `Relation`
- **Task**: drawing `(−2)^x` in the graphing calculator as the two curves `±2^x` it's dense on, shimmering, and `xˣ` as solid for x > 0 and dense on `±|x|ˣ` for x < 0. `denseBranches` rewrites each such power into one ordinary expression per sign, and `compileCurve` gained `where` so a branch is sampled only where its base is negative.
- **Affordances**:
  - Every branch is just a `Node`, so the whole sampling pipeline (restrictions, `solveSet` on the boundaries, special points, pieces) applied unchanged: `−|x|ˣ` ends exactly at x = 0 with no new code. No new struct was needed.
  - "Where it's dense" is a `Relation` like any restriction, so `where` reuses `boundariesOf` and `compileHolds` as they are.
  - `equals` on exponents made "powers with the same exponent share a sign" a one-line check, which keeps `(−1)^x · (−1)^x` correctly dense on y = 1 only.
- **Friction**:
  - A relation list means "all of these hold", with no "any of these". Powers with several different bases (`xˣ + (x + 1)ˣ`) are dense where either base is negative, which a list of restrictions can't say, so they're reported as a problem instead. An `or` of relations, or a `System` that can be a union, would cover it.
  - Nothing says "this power has a negative base" except evaluating it: a parameter base is checked with `evaluateFloat` in the scope, so whether `aˣ` is dense is only known once the scope gives `a`, and changes as a slider takes it across 0.
  - The sign of `x/|x|` is the only way to write sgn(x) with the operators there are; a `sign` function would make the branch `sgn(x)·|x|ˣ` read as what it is.

### 2026-11-21 — Describing dense branches in the explorer

- **Structs**: `Apply` (`power`, `root`, `abs`, `negate`), `Rational`, `Relation`
- **Task**: showing the curves `(−2)^x` and `xˣ` are dense on in the Math Explorer, each with when it applies. `denseBranches` now gives each branch's numerator parity and the exponent they share, so the app can say "at the points where x = p/q in lowest terms, with q odd and p even" without working anything out itself.
- **Affordances**:
  - The exponent is a `Node` like any other, so the app shows it with the same printer as everything else: `1/x` for `ˣ√x`.
  - `exactValue` turned a constant base into its magnitude however it was written: the explorer's parser gives `(−2)` a shape the graphing calculator's doesn't, and building `negate(base)` showed as `(−(−2))^x` there. An exact `Rational` for `|−2|` reads `2^x` in both.
- **Friction**:
  - The odd branch of `xˣ` was built as `(x/|x|)·|x|ˣ` so it would be right on both sides of 0, but it's only drawn where x < 0, where it's `−|x|ˣ`. With one varying base the branch is now built in the simpler form; with several (`(−2)^x + xˣ`) the sign still has to be written `x/|x|`, for lack of a `sign` function.
  - `abs(x)^x` is how `toDebugString` prints the branch, the same missing user-facing printer noted before.

### 2026-11-21 — Dense regions of inequalities

- **Structs**: `Relation`, `Apply` (`power`, `root`)
- **Task**: drawing `y < (−1)^x`, `y ≥ (−1)^x`, `y < xˣ` and `x < y^(1/y)` faithfully in the graphing calculator: each sparkle on a dense boundary growing its whole ray into the region, as thick as the sparkle is wide, over a tint in proportion to the share of solutions. `denseBranches` now takes a relation and several variables, each branch carries its share (⅓), and `compileDenseShare` gives the share at a point.
- **Affordances**:
  - Substituting a branch into a `Relation` gives an ordinary `Relation` (`y < 1`), so the calculator solved each for its boundaries with `solveFor` exactly as it solves any inequality, and `compileHolds` tested each. No new struct was needed for any of it.
  - Each branch decides only through the exponent, which depends only on the variable a region runs along, so every solution is a whole ray across the graph. Testing each branch `Relation` with `compileHolds` on each stretch between boundaries gave those rays.
- **Friction**:
  - The share is a fact about the exponent's rational values (⅔ have an odd denominator, split evenly by numerator), but nothing in structs names "the rationals with an odd denominator". The set-builder could, as `{2m/(2n + 1) | m, n ∈ ℤ}`, though nothing uses it yet; a solution set for `(−1)^x = 1` would.
  - Where a branch applies (`x < 0`) is a list of relations that must all hold; the solid part of a region is where they don't all hold, which the list can't say, so the calculator tests it as "not dense here" itself.

### 2026-11-21 — Comparing values too large for a float

- **Structs**: `Relation`, `Apply` (`power`)
- **Task**: the rays of `y < ˣ√x` stopped short of x = 0 when zoomed in, because `|x|^(1/x)` passes the largest double near x = −0.007 and `compileHolds` treated its `Infinity` as no value. It now tells an overflow from a missing value by the side's own restrictions.
- **Affordances**:
  - `restrictions` works on any operand `Node`, so "is this ∞ a real number too big to hold, or 1/0?" was answered by compiling each side's restrictions, only when a side isn't finite.
- **Friction**:
  - A float can't say why it's `Infinity`: 1/0 and an overflow look the same, so the answer depends on a second pass over the tree. An evaluation that kept a logarithm of the magnitude, or flagged overflow, would make this direct.

### 2026-11-21 — Key points of a curve

- **Structs**: `SetBuilder`, `FiniteSet`, `Relation`, `Lambda` (through the scope)
- **Task**: marking where each curve in the graphing calculator crosses an axis or turns, for clicking, with `compileKeyPoints` in compute: zeros from `solveSet(f = 0)`, turns from `solveSet(f′ = 0)` with `differentiate`, and sampling where those can't be solved.
- **Affordances**:
  - A solution set is a `Node`, so the zeros of `sin x` (`{kπ | k ∈ ℤ}`) and of `x² − 4` (`{−2, 2}`) were listed in the view the same way, with `elementsBetween`, each with its exact value. Endless families needed no special case.
  - `inline` wrote `f(x)` with `f(t) = 2t − 1` out to an ordinary expression, so solving and differentiating a defined function took no more than solving `2x − 1`.
- **Friction**:
  - The exact values `elementsBetween` gives come out in different shapes from one family to the next: `−1/2π` beside `π / 2` for the turns of `sin x`, since one is a `k` put into a set-builder and tidied and the other is a solution as `solveFor` built it. A canonical form for a number like this would let a label show them alike.
  - Nothing says whether a solution of `f = 0` is in the curve's domain: `x²/x = 0` solves to `x = 0`, which is a hole, so each solution is checked against the float. A `FiniteSet` of solutions carrying the conditions it holds under (as a set-builder's `conditions` could) would say it directly.

### 2026-11-21 — Writing structs back as beads

- **Structs**: `Rational`, `Apply` (`add`, `subtract`, `negate`, `multiply`, `divide`, `power`, `root`, `abs`), `Symbol`, `Constant`, `Call`, `Tuple`
- **Task**: showing a key point's exact coordinates, such as `π/2`, as math in the graphing calculator. `writeStrand` in strands writes a struct as the beads someone would type, and a read-only input shows them. compute's `compileKeyPoints` now gives exact values as numbers (`1/a` becomes `1/2` with a = 2) and the curve's value exactly where it's rational.
- **Affordances**:
  - Each kind of struct maps to one kind of bead closely enough that the writer is one switch: `divide` to a fraction bead, `power` to a superscript, `root` to a radical. Reading the result back with the default grammar gives a struct `equals` to the one written, which made round trips an easy test.
  - A negative `Rational` and a `negate` both write as `−`, so a sum with either kind of negative term reads as subtraction without the writer caring which it has.
- **Friction**:
  - Two exact values of the same kind come out in different shapes: `−1/2π` (a `multiply` of a negative `Rational` and `π`) beside `π/2` (a `divide`), so the labels for the two turns of `sin x` look unlike each other. A canonical form for a rational multiple of π, chosen once, would make them match.
  - Putting an exact value into the scope doesn't keep it exact: `evaluateExact(sin x, { x: π/2 })` is approximate, because the scope's value is read as a float. Substituting it into the tree first gives exactly 1.

### 2026-11-21 — Reviewing the log for a redesign

- **Structs**: all
- **Task**: reading the whole log with the owner to choose which representations to keep, recorded as structs ADRs 0001–0003, parse ADR 0003 and root ADR 0002. Once they are implemented, several entries above become obsolete, and new entries should say so.
- **Affordances**: what the log credits most is worth keeping as it is: plain readonly JSON nodes walked through `children`, the operator registry holding only meaning, the `Context` kept beside the tree, the `Rational`/`Approximate` split, relation chains, `SetBuilder`, `Lambda`, `Derivative`, `FunctionDerivative` and `Limit`, issues kept outside the tree, and operations returning the same object when nothing changed.
- **Friction**: most of the friction has one cause: a spelling could change a node's shape (three ways to write minus, `subtract` nested inside `add`, unary `±` against `negate`, `root` against `power`), and style could repeat or contradict the value (decimal digits, unreduced fractions, styles that mean nothing on their node). The decision: canonical shapes with spelling only in style, and style that records formatting choices rather than a second copy of the value.
- **Alternatives**: a separate syntax tree between strands and structs, with a lowering step to a meaning tree. Rejected because strands already record what was written (text parses into beads), and compute's private views already work as a canonical form where it needs one.

### 2026-11-21 — A runtime table of known constants

- **Structs**: `Constant`
- **Task**: #180, a prefactor for root ADR 0002. `knownConstants` in structs lists every known constant once, with its category (`number`, `set` or `function`) and the text `toDebugString` writes. `ConstantName`, `KnownFunction`, `knownFunctions`, `isKnownFunction` and the `constants` object all come from it.
- **Affordances**:
  - A table typed `as const satisfies Record<string, KnownConstant>` gives both the union type and the runtime values, so the hand lists in `constants` (build.ts), `constantSymbols` (print.ts) and strands' `knownFunctions` went away with nothing to keep in step. Strands re-exports the structs names, so the input and the apps import them as before.
  - The input's `defaultSpokenFunctions` is typed `Record<KnownFunction, string>`, so a function added to the table fails typecheck until it has a spoken form; the test that compared its keys with `knownFunctions` was redundant and is gone.
- **Friction**:
  - `knownFunctions` now follows the table's order (`ln` before `log`). Nothing depended on the order, since `longestNameAt` breaks ties only between same-length names that spell the same letters, but a list that decides parsing should not silently depend on a table's order.
  - Writing a constant is still decided in three places with different needs: `toDebugString` (the table's `text`), `writeStrand` (only π, e, ∞ and the functions, since strands can't read ℝ back) and the playground's LaTeX (derived for functions, listed for numbers and sets). Only the first lives in the table.
- **Obsoletes**: the friction in earlier entries that `ConstantName` has no runtime values and strands keeps its function list in step by hand.

### 2026-11-21 — One structural key in structs

- **Structs**: `keyOf`, `symbolKey`, `SymbolNode`, all node kinds (through the key)
- **Task**: moving compute's private `keyOf` (a JSON round trip without `style`), its `scopeName`, and the `JSON.stringify` memos in `findLimit` and the curve refiner onto one structural key and one symbol key in structs, for #179. The apps now read `symbolKey` from structs, with the same strings as before.
- **Affordances**:
  - Nodes being plain JSON made the key a short canonical serialization: sorted fields, `style` and undefined fields left out, so it agrees with `equals` by construction and the tests could compare it to `equals`' own examples (`0.5` against `1/2`).
  - Every caller already keyed by structure in the same spirit, so swapping the key in was an import change; the compute tests passed unchanged.
- **Friction**:
  - The old key depended on the order fields were written in, so two builders that spelled the same node with different field orders would have keyed apart. Nothing did, but nothing stopped it either; the sorted key does.
  - `findLimit`'s memo keyed _with_ style. I judged that unintended (its comment says each part's limit is found once), so it now keys by structure. The one visible effect: if equal parts are written differently, like `0.5` and `1/2`, a limit of the second may come back in the first's style.
  - The evaluator's stand-in for an unknown function hashes its key into a seed, so its made-up values changed with the key's spelling. Nothing depends on those values.
  - compute had a second, unrelated private `keyOf` in `cancel` (a polynomial factor key with a sign flip). It's renamed `factorKey` so the two aren't confused.

### 2026-11-21 — Source maps keyed by path

- **Structs**: `Constant`, `Call`, `Symbol` (with a subscript), and `grouped` style on every kind
- **Task**: parse ADR 0003 (#181). The parse core records a tree of source map entries instead of a lookup by identity, a parselet gives ranges to nodes it builds with `reader.giveRange`, and `parseStructs` matches each child of a node to an entry among the parts of the node's entry, so its `rangeAt` and `nodeAround` answer by path. The name parselet gives `sin` in `sin x` its range and returns the shared `constants.pi`, `constants.e` and `constants.sin`; the script parselet gives `x₁` in `x₁²` its range; the bracket parselet gives its result the range inside its brackets, which `rangeAt` and `nodeAround` now return as `inner`.
- **Affordances**:
  - `children` was all `parseStructs` needed to turn a tree of entries into paths: matching a child to the first unused entry for that object among its parent's parts tells the two π in `π + π` apart, because they were recorded in order, under the sum's entry.
  - Builders keep their arguments' identity, so a node's children are found among the entries recorded while it was parsed even when a parselet returned a copy (`grouped` returns one, and the parts of `(a + b)` are the ones recorded under the entry for `a + b`).
- **Friction**:
  - A child isn't always recorded under its parent's entry: the script parselet gives `x₁` its range after it parsed the subscript, so the subscript's entry sits beside `x₁`'s, not inside it. The match looks among the entries around a node too, innermost first.
  - `x₁`'s range is the script bead, so it has the superscript's slot in it too, and the exponent of `x₁²` would have lost to `x₁` in `nodeAround`. A node found inside a slot now wins over one that only has the slot's bead.
- **Obsolete**: the earlier notes that a parselet must never return a shared node, that constants are built fresh for their ranges, that `sin` in `sin x` and `x₁` in `x₁²` have no ranges of their own, and that parse results are tracked by node ("Parsing beads into sums and products", "Parsing fractions, radicals, scripts and decimals", "Parsing letters, constants and functions", and "`∞` and `π` as constant characters in the name parselet") no longer hold.

### 2026-11-21 — Rational style as formatting choices (#183)

- **Structs**: `Rational` (`RationalStyle`), `Approximate` (`ApproximateStyle`)
- **Task**: carrying out structs ADR 0002 for rationals: `places`, `scale`, `sign` and `exponent` in place of `digits`, unreduced parts and mantissa strings, with no `"integer"` notation. The builders, the number parselets, `toDebugString`, `writeStrand`, the playground's LaTeX printer, compute's `styledRational` and the graphing calculator's `writtenNumber` follow.
- **Affordances**:
  - A minus on a number is now the same node with its value negated: the unary minus parselet copies the node and flips the numerator's sign, whatever the notation, since nothing in the style repeats the value. Before, it rebuilt each notation from its digit strings. This makes obsolete the "negative number" affordance and the mixed-number note in "Implicit multiplication, unary minus and mixed numbers" (2026-11-01), and the digit notes in "Parsing fractions, radicals, scripts and decimals" (2026-10-31).
  - Compute's results carry style with no regenerated digits: `styledRational` gives `{ notation: "decimal" }` and the digits come from the value, so `Q.decimalDigits` went away. The decimal-digits friction in "Carrying style through compute" (2026-10-07) is obsolete.
  - `integer(0)` and `rational(0)` are now identical, so the restriction `ne(b, 0)` matches what tests build. The `notation: "integer"` friction in "Restrictions and special points for graphing" (2026-11-09) is obsolete, and so are the raw-digits complaints about printing an `Approximate` in "Exact and floating-point evaluation as structs" (2026-11-08).
  - All three printers spell a rational through one function, `spellRational`, which works out the digits from value and style and falls back to the default spelling when a style asks for the impossible (a decimal for ⅓, too few places). That function is the only place that knows how `scale`, `places` and `exponent` turn into digits.
- **Friction**:
  - The mixed-number parselet used to read the fraction's written parts off its style. Now it gets them back from value and scale with `spellRational`, which works but is a round trip through the value to recover what the fraction bead held.
  - An improper fraction part, as in `3 12/8`, still parses as a mixed number (value 9/2), but the style can only say "scale 4", so it writes back as `4 4/8`. The value is kept and the spelling isn't. `validate` (#186) could report a mixed number whose part isn't proper, or the parselet could leave `3 12/8` to the implicit product, which changes its meaning; I kept the value.
  - A fraction written with its minus in the denominator, `1/(−2)`, has no style to say so; `fraction(1, -2)` is −½ with the minus outside the bar.
  - "Is this rational an integer written as digits?" used to be `notation === "integer"`. It's now "no style and denominator 1", which only holds because no parselet builds an unstyled non-integer rational. The parselets' `isPlainInteger` relies on that.
  - Percent and scientific notation build, print and write (`12.5%`, `1.20×10³`), but no parselet reads them, so they don't round-trip through `writeStrand`: `1.20×10³` reads back as a product. Reading them is a grammar change, which is the owner's call.
- **Decisions**:
  - `places`, `scale` and `trailingPoint` are recorded only when they differ from what the value needs, so `decimal("0.5")` is `{ notation: "decimal" }` and `fraction(1, 2)` is `{ notation: "fraction" }`. A fraction bead of integers keeps `notation: "fraction"`, so ½ typed as a fraction and `rational(1, 2)` still differ in style.
  - `toDebugString` rounds an approximate number to its significant digits and drops zeros that only the rounding made after the point, so 0.49999999999999994 to 15 digits prints as `0.5`, while `approximate("3.140")` keeps its zero. With scientific style it prints a mantissa and a power of ten. A sign-on-numerator fraction prints as `(-1)/2`, and the default as `-1/2`. The playground's LaTeX printer still prints an approximate number's raw value.

### 2026-11-21 — `grouped` as a list of brackets

- **Structs**: `grouped` style on every kind, the `Grouped` style and the shared `Bracket` type, `toDebugString`
- **Task**: structs ADR 0002's `grouped` (#182). `grouped` is now the list of brackets a node is written in, outermost first, and the `grouped` builder adds its pair outside any the node already has, so the bracket parselet keeps both pairs of `((x))`. `toDebugString`, the playground's LaTeX printer and `writeStrand` write every pair. `GroupingBrackets` is now `Bracket`, and `GroupedStyle` is `Grouped`.
- **Affordances**:
  - Changing the builder alone was enough for the parser: the bracket parselet already wrapped what it parsed, and the source map already pointed `inner` at the innermost brackets, so `((x))` parsed with both pairs and the right range without touching the parselet.
  - Every reader that only asked "is it grouped?" (`style?.grouped` truthy) kept working unchanged. Only the writers and the two places that asked _which_ bracket needed changing.
- **Friction**:
  - Compute added round brackets to sums it puts in a product and stripped them again in `cancel` and the derivative constructors, stripping the user's too. It now adds a pair only to an ungrouped sum, and takes off only the outermost pair, the one `asFactor` would give, so `((x + 1))² / (x + 1)` cancels to `(x + 1)`. `keepGrouping` copies a sum's brackets onto its result only when the result has none, so nothing doubles. #187 removes this logic.
  - The graphing calculator's "is this a point?" check compared `grouped` to `"round"`. It now reads the innermost bracket, so `((1, 2))` is still a point. Tuples get their own `brackets` in #185, which removes the guess.
  - `writeStrand` now writes `[` as an implicit product, as in `2[x+1]`, because the parser reads it that way. It writes curly grouping as `{x}`, which the default grammar reads back as a finite set: curly grouping has no spelling in strands that reads back as itself.
  - An empty list, `grouped: []`, is truthy, so readers that test `style?.grouped` would call it grouped. Nothing builds one.

### 2026-11-21 — Function names declared once, in the Context

- **Structs**: `Context`, `Call`, `Symbol`, `Constant`
- **Task**: #190, root ADR 0002. `Context.functions` holds `FunctionDeclaration`s (`{ name, parenthesesRequired }`), by default `defaultFunctions` (the known functions, parentheses optional). The grammar's `names` piece lost `functions`; the name parselet, the input's name reader and the chunk keys read the context's.
- **Affordances**:
  - One list answers "is this a function, and how is it called" for parsing, reading aloud and moving by chunk, so a question that declares `lcm` or `area` gets them parsed, read and chunked together, and changing the context re-splits runs of letters with no grammar rebuilt.
  - A declaration names a string, not a `SymbolNode`: whether the call's function is the known constant or a symbol of that name follows from the table (`isKnownFunction`), so one shape covers `sin` and `f`.
  - The parentheses flag made multi-letter context functions fall out: `area(r)` with `area` required is a call, and `area` alone one symbol, where before a context function could only usefully be one letter.
- **Friction**:
  - Giving `functions` replaces the defaults, as `constants` does, so `{ functions: [f] }` silently drops `sin`. Every app and most tests had to write `[...defaultFunctions, f]`. Merging with the defaults would be friendlier but leaves no way to take `log` out; a context option such as "no known functions" would make the common case short.
  - A declaration has no subscript, so `f₁(x)` can't be declared; the old `SymbolNode` shape allowed it in type, though parsing never used it.
  - The input threads the context to readers in four places (`ReadAloudOptions`, `ReviewOptions`, announcements, `chunkBoundary`) beside the config, since the context is per question and the config per app.
- **Obsoletes**: the earlier friction that function names lived in both the grammar and the `Context` with different meanings.

### 2026-11-21 — Naming an unsupported bead, and keying parses on what a Context says

- **Structs**: `Context`, `keyOf`, `contextKey`
- **Task**: #192. `StructsIssue` gains `beadType` on an `unsupported` issue, and the input's parse cache keys on a structural `Context` key.
- **Affordances**:
  - `beadType` needed no change to the parse core: its `Issue` stays `{ kind, range }`. `parseStructs` reads the bead under the issue's range, and when that's one bead other than a char, names its type. The unclaimed-bead parselet's range was already "the bead", so the information was there all along.
  - `keyOf`'s canonical form works on a `Context` unchanged, since a context is plain data whose nodes' styles don't change what it means. `contextKey` is one line over the same helper.
- **Friction**:
  - Only an issue over exactly one non-char bead gets `beadType`. A subscript after a number names `subsup` (the bead that couldn't attach), and `sin₂x`, whose range is the name and its script, names nothing. A decline that carried its own data would be more precise, but that's a core API change for the owner.
- **Decisions**:
  - The structural key is `contextKey(context)` in structs rather than calling `keyOf` on a context, so `keyOf` stays typed to trees. The input works out each context object's key once (a `WeakMap`), which relies on contexts not being mutated, as their `readonly` fields already say. The last cache level is a `Map` by key, so it holds one parse per distinct context per contents and grammar, freed with the strand.

### 2026-11-22 — `Apply` as a union keyed by operator

- **Structs**: `Apply`, its per-operator styles (`MultiplyStyle`, `DivideStyle`, `PowerStyle`, `RootStyle`, `AbsStyle`, `NegateStyle`, `LogicStyle`), `ContextApply`
- **Task**: structs ADR 0002 rule 4 (#184). `Apply<O>` is the node of one operator and plain `Apply` the union of every built-in one plus `ContextApply`, for operators a context adds, which can only be grouped. `multiplication` became `MultiplyStyle.sign`, `power: "onFunction"` became `PowerStyle.onFunction: true`, and `division` became `DivideStyle.notation`, which has no `"fraction"`: `divide.fraction` now builds the same node as `divide`. `abs.function` builds `abs(x)`. `RootStyle.showIndex` and `NegateStyle.afterPlus` exist as types only; #189 and #187 start using them.
- **Affordances**:
  - Narrowing on `operator` (an `if` or a `switch`) narrows the style with no helper, and builders return `Apply<"multiply">` and so on, so `withStyle(add(1, 2), { sign: "dot" })` and `apply("add", …, { sign: "dot" })` stop typechecking. Code that only walked `args` or rebuilt with `{ ...node, args }` needed no change.
  - Few readers existed: `toDebugString`, the playground's LaTeX printer, `writeStrand`, and compute's `product`/`multiplicationOf`. Each was a rename.
- **Friction**:
  - TypeScript can't type "any string but a built-in id", so `ContextApply.operator` is `string` and narrowing on `"multiply"` still leaves `ContextApply` in the union. To keep `node.style?.sign` readable after narrowing, `ContextApplyStyle` lists every built-in style field as `?: never`. The narrowed node is `Apply<"multiply"> | ContextApply`, not `Apply<"multiply">`, so passing it to something that wants the exact operator needs a guard; compute's private `isApply` became generic for that. A branded id (`string & { brand }`) didn't help: TypeScript still treats the literal as comparable.
  - The ADR's `notation` is shared by `DivideStyle`, `AbsStyle` and `LogicStyle` with different values, which is fine per operator but means a reader of the plain `ApplyStyle` union can't tell which it has without the operator.
  - Compute still writes `sign: "implicit"` on the products it builds, because `toDebugString`'s default for a product is `*`, and compute's results and tests print `2x`. ADR 0002 rule 2 says the default should be the textbook spelling, so compute needn't copy style; making `toDebugString` write an unsigned product implicitly where that reads unambiguously (as `writeStrand` already does) would let compute drop it, at the cost of rewriting many expected strings. Left for a later ticket.
- **Decisions**:
  - `writeStrand` honours the apply styles it can write: `×` and `·` between every factor, `÷` (left-associative at product level, so `6÷(3÷2)` keeps its brackets and the right operand is bracketed whenever it binds no tighter than a written product), `abs(x)`, and `sin²(x)` for a power on a call. A slash is written as a fraction bar, because the input has no `/` that reads back. `abs(x)` doesn't read back as `abs`: the default grammar has no `abs` function.
  - An implicit product writes `·` where juxtaposition would misread, as an unsigned one does, so `multiply.implicit(2, 3)` is `2·3` rather than `23`.

### 2026-11-22 — Typed styles for the non-apply kinds

- **Structs**: `Tuple` and `TupleStyle`, `Vector`, and the call, inverse trig, finite set, interval, set-builder, matrix, derivative and function-derivative styles
- **Task**: #185, structs ADR 0002 for every kind but `apply`. A tuple's `brackets` (round by default, `"none"` for a bare list) is its own style, so `(1, 2)`, `[1, 2, 3]` and `1, 2` parse to tuples differing only in `brackets`, and `((1, 2))` is a point grouped once. `Vector.orientation` is meaning, and no style field names a default (`parentheses?: false`, `emptySymbol?: true`, `openEnd?: "outwardSquare"`, `separator?: "colon"`, no `"arc"`, `"operator"` or `"prime"`).
- **Affordances**:
  - The bracket parselet no longer guesses: a comma list inside brackets takes them as its `brackets`, and anything else is grouped. `isBareTuple` and the graphing calculator's `isPair` and `pairsOf` read one field instead of inferring a bare list from missing grouping.
  - `equals` and `keyOf` walk every field but `style`, so moving `orientation` out of style made row and column vectors unequal with no change to either.
  - `tuple.bare(…)` beside `tuple(…)`, like `call.bare`, keeps the bare list as short to build as the point.
- **Friction**:
  - Compute has no vector or matrix arithmetic yet, so nothing multiplies by `orientation`; only printers read it so far. `vector` now defaults to a column (the linear-algebra convention) where the old printers defaulted to a row, so `vector([1, 2])` prints `[1; 2]`.
  - `writeStrand` writes `sin x` without parentheses only when its argument is an atom, and then writes a `·` before a factor after it and brackets it as a base, because the name parselet reads an implicit product or a power after it as part of its argument (`sinxy` is `sin(xy)`, and `sinx²` doesn't parse). A call of anything else keeps its parentheses, which reads back equal but not identical.
  - Curly brackets still have no spelling in strands that reads back as themselves: a curly tuple `{1, 2}`, like curly grouping, reads back as a finite set. Telling them apart needs the grammar, which is the parse boundary.
  - Round brackets written out are the same as no style, so a parser has to leave `style` off for round to keep `(1, 2)` and `tuple(1, 2)` identical. Nothing stops `{ brackets: "round" }` being built.
- **Obsoletes**: the #182 entry's note that the graphing calculator reads the innermost bracket to find a point.

### 2026-11-22 — Total builders and `validate`

- **Structs**: `fraction`, `rational`, `mixed`, `matrix`, `chain`, `derivative`, `functionDerivative`, and the new `validate(node, context)` with `Problem`
- **Task**: #186, structs ADR 0003. No builder throws on math: over zero, `fraction`, `rational` and `mixed` build the division (or the sum `1 + 2/0`) they were written as, and the others build what they're given. `validate` reports arity and unknown operators against the context's registry, `onFunction` on a power whose base isn't a call, `emptySymbol` on a set with elements, too few places and a decimal, percent or scientific notation for a value that never ends, ragged matrices, crossed intervals (where both ends are exact rationals or ±∞), relation chains without one more operand than operators, a derivative with no variable, and a function's derivative whose order isn't a positive integer. The strands parselets lost their pre-checks for zero denominators and ragged matrices, and the relation parselet builds with `chain` instead of by hand.
- **Affordances**:
  - The fraction parselet's zero check simply went: `fraction(1, 0)` is `divide(1, 0)`, which is what it fell back to anyway. The relation parselet's hand-built relation became a `chain` call, so no parselet builds a node by hand to dodge a throw.
  - Rules are listed by node kind in `validate.ts`, each a generator yielding `{ kind, message }`; `validate` adds the path, and each rule sees the node's parent and the context. #187's `afterPlus` (a term of a sum) and positive-literal `negate` rules are one entry each, plus a `ProblemKind`.
  - `validate` in compute's `expectSameValue` and `expectSolutions` checks every input and result those property tests see, and all of them were already valid. The input's example fixtures and strands' round-trip tests validate what they parse.
- **Friction**:
  - Totality changes return types: `fraction(1, 2)` is `Rational | Apply<"divide">` and `mixed` can also be a sum or a negation. Two compute tests read `.numerator` off a builder's result and needed a `kind` check, and an `each` table typed `Rational` became `Node`. `rational(n)` with one argument keeps `Rational` through an overload, since its denominator can't be zero; the overwhelmingly common use of `fraction` is literal non-zero denominators, where the union is noise.
  - The matrix parselet now builds a ragged matrix from a ragged grid bead, which `validate` reports, so "parse results are valid by construction" holds only for well-formed beads. A grid bead is rectangular by its layout, and parse-latex declines ragged environments (`raggedRows`) before building a bead, so in practice nothing reaches it.
- **Decisions**:
  - Malformed literals still throw: `decimal("1.2.3")`, `integer("1.5")`, `integer(2 ** 60)`, `rational(0.5)`, `approximate("abc")`, and `add(1, Infinity)` through `toNode`. ADR 0003's point is that a parselet never needs a try/catch or a pre-check, and these never reach one: every parselet passes builders the digits its grammar matched, as strings. They're not math with no rational meaning (there's no honest node for "1.2.3" or a float that's lost precision) but mistakes in the calling code, like passing the wrong type, so throwing at the call site is the most useful report. Making them total would mean inventing a node (a symbol named "1.2.3"?) that `validate` then has to recognise. `rationalFromBigInts` also still throws on a zero denominator: it's the low-level constructor of a `Rational`, not a builder of what was written, and every builder now checks for zero before calling it.
  - `fraction(1, 0)` has no problem: `1 / 0` is a well-formed tree whose value is undefined, which is compute's business, as `divide(1, 0)` always was.
  - Crossed intervals are reported only when both ends' values are known without compute (rationals, their negations, and ±∞); `(b, a)` is accepted.

### 2026-11-22 — `√x` as `root(x, 2)`, and one copy of the root and power domain

- **Structs**: `Apply<"root">` with `RootStyle.showIndex`, `Apply<"power">`, `sqrt` (and the new `sqrt.showIndex`)
- **Task**: #189, the root part of structs ADR 0001. `sqrt` was already `root(x, integer(2))`, never its own operator; what was missing was a way to say an index of 2 was written. The radical parselet now sets `showIndex` when an index slot holds a 2, and `writeStrand` and the playground's LaTeX printer write an index of 2 only when it's shown, so `²√x` reads back identical. In compute, `realPower.ts` holds the real domain of both operators, and floating-point evaluation, the test evaluator, `restrictions` and `solveSet` read it. This supersedes the friction in "The xth root of x, and zeroth roots": the copies are gone.
- **Affordances**:
  - The unwritten 2 already took the radical bead's range through source-map inheritance, and a written 2 already had its own, so the source map needed nothing.
  - Describing an exponent by its value and whether it's p/q with q odd covered both operators: a root's exponent is `1/n`, odd when `n` is an odd whole number, and a power's is odd when it's whole or written as such a rational. "What the base needs" is then one four-way answer (anything, ≠ 0, ≥ 0, > 0), and new tests check that `ⁿ√x` and `x^(1/n)` agree on values and restrictions for several `n`.
  - Sharing the `solveSet` case fixed the drift the old entry noted: `x⁻² = 0`, `x⁰ = 0` and `xˣ = 0` now have no solutions, as the matching roots already did.
- **Friction**:
  - JavaScript's `**` is real for a negative base whenever the exponent is whole in floating point, so `ˣ√x` just left of 0 (exponent −10000) came back as ∞ until the shared function returned NaN itself for a negative base without an odd denominator. A shared helper has to state the rule, not lean on `**`.
  - The test evaluator (`evaluate.ts`) was a fourth copy, with plain `**` for powers, so it gave NaN for `(−8)^(1/3)` where `compileFloat` gave −2. It reads the shared rules now.
  - `limit`, `dense` and `differentiate` still reason about root indices themselves (`limit` checks only whether the index is even). They ask different questions (one-sided limits, a varying exponent, the power rule), so they were left as they are.
- **Decisions**:
  - `showIndex` is set when the written index is the number 2 however it's written (`2`, `2.0`, `(2)`), since those are exactly the indices a printer would otherwise drop. Any other written index needs no style.
  - `sqrt.showIndex(x)` follows `abs.function` and `power.onFunction`: a variant builder named for its style, so `²√x` doesn't need `withStyle`.
  - `ⁿ√a` stays a node of its own (the ADR's rejected option): sharing happens in compute, through `rootExponent(n)`, not by rewriting roots as powers.

### 2026-11-22 — Subtraction as a sum with a negated term

- **Structs**: `add`, `subtract`, `negate`, the `subtract` operator (removed), `NegateStyle.afterPlus`, `toDebugString`, `validate`; strands' sum and unary-minus parselets and `writeStrand`; compute's term view, walker and output builders; the playground's LaTeX printer
- **Task**: #187, structs ADR 0001's subtraction. `subtract(a, b)` builds `add(a, negate(b))`, `add` spreads a sum among its terms unless it's grouped, and `negate` on a rational that isn't negative builds the negative rational with the same style, so `−2`, `−½` and `−(2)` are numbers and `−(−2)` stays a negation. The `subtract` operator is gone from the registry and `ApplyStyles`. `a + b − c` parses to one sum of three terms, the `−c` with its own range from its minus (through `giveRange`), and `a + −b` to the same tree with `afterPlus` on the negation. `toDebugString`, the LaTeX printer and `writeStrand` write a negative term after the first as subtraction, and `afterPlus` as `+ −`. `validate` reports `afterPlus` anywhere but a later term of a sum (`misplacedStyle`) and a negation of a literal that isn't negative (`negatedLiteral`).
- **Affordances**:
  - Compute's "whole sum" went with almost no other change. `termsOf` is now each argument of one `add`, with a negation or a number written with a minus in front read as its opposite subtracted, and the walker rewrites every node, so `isPiece` and the parent it needed are gone. `sumOf` builds with `add` and `negate`, so its results are canonical by construction: `x − 2` comes out as `add(x, −2)` because `negate(2)` folds.
  - Most tests needed no change, because they build their expected trees with the `subtract` builder, which now builds the canonical shape too. Only tests that asked about brackets compute added or kept, or about a range, changed.
  - The sum parselets became one small `defineSumParselet` that appends to the sum on its left with the `add` builder, so flattening is the builder's rule rather than the parselet's `joinOperation` check.
- **Friction**:
  - A rewrite that replaces a child can leave a non-canonical parent: simplifying `x − 0.5²` turned `negate(0.5²)` into `negate(0.25)`, which `validate` (through `expectSameValue`) caught in the property tests. `mapChildren` now rebuilds a sum or negation whose children changed with the builders. Every operation goes through it, but a rewrite that builds an `apply` by hand can still make one; `apply` itself stays raw.
  - `negate` returns `Apply<"negate"> | Rational`. An overload keeps `Apply<"negate">` for a string, symbol or `apply` argument, so `withStyle(negate("b"), { afterPlus: true })` still typechecks.
  - `nodeAround` can answer with `−c`'s range, but in a flat strand every gap inside it also touches `b` before it or `c` inside it, which win. It answers with a negative term when the position is in a slot of the term's own bead, as in the numerator of `1 − ½`.
- **Decisions**:
  - `3 + −2` is `add(3, −2)`: the minus folds into the 2 as the ADR says, and a rational has no `afterPlus`, so it writes back as `3 − 2`. The `+ −` spelling survives only on a negation of something that isn't a literal (`a + −b`, `3 + −(−2)`), even though ADR 0002 gives `3 + −2` as `afterPlus`'s example. Keeping it would need `afterPlus` on a rational's style too.
  - Compute neither adds nor reads `grouped`. `asFactor`, `groupedSum`, `keepGrouping` and `withoutFactorBrackets` are gone, and `expand` no longer looks at brackets to decide what to multiply out (a negated sum is enough). Printers parenthesize a sum that's a factor by precedence. A node keeps the brackets it was written in, so `(x + 1)²/(x + 1)` cancels to `(x + 1)`, but a sum compute rebuilds is a new sum without them, so `[x + 7y + x]` combines to `2x + 7y`.
  - Compute reads through every sum inside a sum, grouped or not, as the ADR says, so `1 + (2 + x)` simplifies to `3 + x` and `x + (x + 1)` combines to `2x + 1`. A negated sum is still one term.
  - `negate(0)` is `0`, as unary minus on `0` already gave.
- **Obsoletes**: the friction in "Reading polynomials off sums" (2026-10-07) about three spellings of minus, `subtract` nesting into chains and compute reading brackets; the "whole sum" note in "Compute without traces" (2026-11-08); and the #182 entry's note on compute adding and stripping brackets.

### 2026-11-22 — `±` as a unary term of a sum

- **Structs**: `plusMinus`, the `plusMinus` operator (now unary, `prefix`), `toDebugString`; strands' `±` parselet and `writeStrand`; compute's `branchesOf` and `solveFor`; the playground's LaTeX printer
- **Task**: #188, the last part of structs ADR 0001. `plusMinus(a, b)` builds `add(a, plusMinus(b))`, the same shape as subtraction, and `plusMinus(b)` is the only `plusMinus` node, so the registry's arity is one. The infix `±` parselet is now one more `defineSumParselet`, appending `±b` to the sum on its left with its own range from the sign, so `a + b ± c − d` is one sum of four terms. `toDebugString`, the LaTeX printer and `writeStrand` write a `plusMinus` term after the first as `a ± b`. `branchesOf` replaces the first `±b` with `b`, then `−b`, through `mapChildren`, so the values are canonical (`1 ± (x + 2)` gives the flat `1 + x + 2`). With this the ADR is fully implemented, and its status is now "Accepted".
- **Affordances**:
  - The #187 work made this small: `defineSumParselet` and `giveRange` took `±` with a one-line term builder, and `branchesOf` only lost its two-argument case. The builder still takes two arguments, so compute's quadratic formula and most tests didn't change.
  - Giving `plusMinus` its own case in each printer's sum loop, next to the negative term, kept "how a term after the first is written" in one place per printer.
- **Friction**:
  - `solveFor` returned an equation already solved for the variable, such as `y = ±√(16 − x²)`, as one value with the `±` still in it, which floating-point evaluation can't give a value for. It now splits that value with `branchesOf` too, so the graphing calculator draws both halves of the circle.
  - The debug spelling of `plusMinus` changes from infix to prefix. Its precedence stays 50, so `±(x + 1)` and `(±2) * x` print as before.
- **Decisions**:
  - `plusMinus` keeps one overloaded builder (`Apply<"plusMinus">` with one argument, `Apply<"add">` with two) rather than a separate name for the sum, as the ADR keeps builder names.
  - A unary `±` written on its own takes scripts but not products, as the parselet reads it, so `writeStrand` writes `plusMinus(2x)` as `±(2x)` and `(±2)x` as `±2x`. A `±` term in a sum takes a whole product, as the infix parselet reads: `a ± 2b`.

### 2026-11-22 — A logarithm's base stays positional

- **Structs**: `Call` with `constants.log`, `logBase`, `knownConstants`, `validate`; strands' `writeStrand`
- **Task**: #191's first judgement call: whether a logarithm's base becomes a named field or stays the second argument behind `logBase`. It stays positional. What changed is that a base can no longer go unnoticed somewhere it means nothing: the `knownConstants` table gives a function's arity when it isn't one (`log` takes one or two), `functionArity` reads it, and `validate` reports a known function called with the wrong number of arguments as `arity`, so `call(constants.sin, x, 2)` and `call(constants.log, x, 2, 3)` are problems. `writeStrand` now writes the base as a subscript, `log₂(8)` and `log₂x`, which reads back identical, where before it wrote `log(8,2)`.
- **Affordances**:
  - The base is a child like any other, so `children`, `keyOf`, `substitute`, compute's `restrictions` (base > 0, base ≠ 1) and the evaluators reach it with no case of their own; a named field would have needed one in each walk, for one function.
  - The arity check was one entry in `validate`'s rules for `call` plus one field in the table that already lists the functions, so the friction in "A logarithm's base as its second argument" (2026-10-31) that "nothing stops `call.bare(constants.sin, "x", 2)`" is answered by `validate` rather than by the type.
- **Friction**:
  - Readers still have to know that the second argument of `log` is its base; `logBase` names that, and remains the only way to ask.
- **Alternatives**:
  - A `base` field on `Call`, which the 2026-11-01 entry suggested: impossible to miss, but a field every other call carries empty, and every generic walk would have to know it.
  - A `log` kind or operator with `{ argument, base }`: it would split logarithms from `ln`, `exp` and the other calls that the name parselet, the evaluators and `restrictions` treat alike, and a context's own functions would still be calls.

### 2026-11-22 — One `{ bound, body }` view of binders

- **Structs**: `Lambda`, `Limit`, `SetBuilder` (as binders), the new `binderOf`, `outsideOf` and `Binder`, `freeSymbols`, `substituteAll`
- **Task**: #191's second judgement call, one `{ bound, body }` shape for binders. I made it a view rather than new fields: `binderOf(node)` gives a binder's bound symbols and its body, each with its path, as `children` does, and `outsideOf` gives the rest of its children (a limit's point, a set-builder's domains). `freeSymbols` and `substituteAll` now have one binder case each instead of one per kind, and a set-builder's element and conditions are walked as one body with no tuple wrapped around them.
- **Affordances**:
  - Paths made the view enough for rewriting as well as reading: `substituteAll` renames a captured symbol and replaces in the body with `replaceAt` at the paths `binderOf` gives, so nodes with nothing replaced still come back by identity. Every existing `freeSymbols` and `substitute` test passed unchanged, including the limit whose point mentions its own variable.
  - A future sum, product or integral is a case in `children` and a case in `binderOf`; `freeSymbols` and `substitute` follow. That answers the note in the first entries that adding binders means extending `freeSymbols` case by case, and the friction in "Adding derivatives and limits" (2026-11-10) that `substitute` wrapped a set-builder's element and conditions in a tuple.
- **Friction**:
  - The node fields still differ (`params`, `variable`, `bindings[i].variable`; `body`, or `element` and `conditions`), so code that builds a binder, like compute's `inline` applying a lambda, still knows each kind. Only walks that respect binders are generic.
  - Compute's `inline` leaves every binder as it is (its `default` case), so a definition in the scope isn't written out inside a limit or set-builder. With `binderOf` it could hide the bound names and walk the body; nothing needs it yet.
- **Alternatives**:
  - Renaming the fields to `bound` and `body` on every binder. A set-builder's body would have to be one node, which its element and conditions aren't without inventing a pairing node, and its domains and a limit's point would still need fields beside it; parselets, printers, `writeStrand`, compute and the apps would all change for names that read worse (`lambda.bound` for parameters). The view gives the walks one shape and leaves the JSON as it reads.

### 2026-11-22 — A `sign` operator

- **Structs**: the new built-in operator `sign` (`Apply<"sign">`, style `Grouped`) and its builder; compute's evaluators, `differentiate`, `findLimit`, `solveSet`, `evaluationProblems` and `denseBranches`; the playground's LaTeX printer
- **Task**: #191's third judgement call. `sign(x)` is a unary operator in the registry, printed `sign(x)` by `toDebugString` and `\operatorname{sgn}` by the playground. Compute gives its exact value (−1, 0 or 1), its float value (`Math.sign`), its derivative (0), its one-sided limits (1 or −1, the way `findLimit` already rewrote `|u|` beside a point, so `sgn x` at 0 is `sidesDiffer`) and solves `sgn u = 0` as `u = 0`. `denseBranches` builds the odd branch of a varying base beside a constant one as `sign(x)·|x|ˣ` instead of `(x/|x|)·|x|ˣ`.
- **Affordances**:
  - An operator rather than a known function was the choice that needed no parsing decision: `Apply` is a typed union keyed by operator, so `sign` got its style type, builder and arity check from the registry entry and one line in `ApplyStyles`, and every compute walk that falls through on an unknown operator already treated it as having no value until given a case.
  - It answers the friction in "Dense branches of a negative base to a variable power" and "Describing dense branches in the explorer" (2026-11-21): the branch now reads as what it is, and has a value at x = 0 where `x/|x|` had none.
- **Friction**:
  - `sign`'s derivative is 0 but undefined at 0, and nothing says so: `restrictions` of the derivative is empty. `|x|`'s derivative, `x/|x|`, carries its restriction through its denominator; keeping that form for `abs` rather than `sign(x)` keeps x ≠ 0 visible.
  - No parselet reads it. `sign` isn't a known function, since adding `sgn` or `sign` to the `knownConstants` table would change how those letters parse today (an implicit product of symbols), which is the owner's call. So `writeStrand` writes nothing for it ("can't write yet"), rather than letters that read back as a product, as `abs(x)` does.
- **Alternatives**:
  - A known function `sgn` in the constants table, called with `call`: it would parse with the name parselet once added, but `sgn` would then read as a function in every question, and compute treats known functions as transcendental calls in places (`restrictions`, `differentiate`'s chain rule table) where `sign` behaves like `abs`. An operator sits with `abs`, which is where compute's cases for it went.

### 2026-11-22 — `and`, `or` and `not` over relations

- **Structs**: `Apply<"and" | "or" | "not">` with `LogicStyle`, the new `Condition` type and `isCondition`, `toDebugString`; compute's `holds`, `compileHolds`, `compileCurve`'s `where`, `specialPoints` and `denseBranches`; the graphing calculator's dense regions and the explorer; the playground's LaTeX printer
- **Task**: #191's fourth judgement call. The operators already existed; what was missing was anything that read them. `Condition` names what holds or doesn't (a relation, a system, or `and`/`or`/`not` of conditions). `holds` and `compileHolds` test them, three-valued: an `or` holds if any argument does even where another has no value, and an `and` fails if any argument does. `compileCurve`'s `where` takes conditions, and a condition's boundaries are those of every relation in it. `denseBranches` uses it at once: several bases with the variable in them (`xˣ + (x + 1)ˣ`) are dense where `x < 0 ∨ x + 1 < 0`, with the odd branch `sign(x)·|x|ˣ + sign(x + 1)·|x + 1|ˣ`, so the `severalBases` problem is gone. `toDebugString` writes `∧`, `∨` and `¬` by default and words with `notation: "words"`, as ADR 0002's `LogicStyle` says, and parenthesizes a relation under `¬`.
- **Affordances**:
  - Being ordinary operators, `and` and `or` needed no change to `children`, `keyOf`, `substitute` or `validate`, and `compileHolds` of a dense region's `where` worked in the graphing calculator as soon as `holds` read them.
  - Answers the friction in "Dense branches of a negative base to a variable power" (2026-11-21) that a relation list can't say "any of these", and makes its several-bases problem obsolete.
- **Friction**:
  - `restrictions` still returns `Relation[]`: no domain rule it knows needs an `or` yet (each rule is "this part needs …", all of which must hold). Its result and a curve's `where` are concatenated in `compileCurve`, so the boundary code now reads conditions, and a restriction that needs an `or` can be added without changing callers' types beyond `Relation` to `Condition`.
  - A boundary point of an `or` is included in the domain only if every relation in it includes it, as `compileCurve` merges boundaries; for `x ≤ 0 ∨ x > 0` that's wrong at 0, though the curve's own value there (where the `where` is tested) still decides whether it's drawn.
  - The graphing calculator solved each relation in `where` for its boundaries by reading `operands`; with conditions it walks them with `visit` for their relations. That's structure, not math, but it's the second place (after compute's `relationsIn`) that flattens a condition to its relations.
  - No parselet reads `∧`, `∨`, `¬` or the words, so `writeStrand` writes nothing for them, and a student can't type "x < −1 or x > 1". That's grammar, for the owner.
- **Decisions**:
  - `validate` doesn't require `and`/`or`/`not` to have conditions as arguments: propositional symbols (`p ∧ q`) are a plausible use, and `isCondition` answers the question where a caller needs it. `holds` gives nothing for `and` of values, as for any non-condition.
  - A system is still "all of these" and separate from `and`; an `and` of relations means the same, and nothing yet needs one to become the other.

### 2026-11-22 — Exact irrationals and results with conditions

- **Structs**: `Rational`, `Approximate`, `Condition`, `Relation`, `SetBuilder`; compute's `exactValue`, `cancel`, `solveFor`, `solveSet` and `compileKeyPoints`
- **Task**: #193, settling two open questions from #178. Building each is a follow-up issue. Checking the graphing calculator in the browser showed the first one again: the turns of `2 sin x` are labelled `(π/2, 2)` and `(−½π, −2)`.
- **Decisions**:
  - **An exact irrational is a compute value, not a struct.** Compute gets one exact type, a sum of terms `q · πᵏ · √r` (q rational, r square-free), that `exactValue` and `evaluateExact` work in, and one writer that turns it back into a struct in a single spelling (`π/2` and `−π/2`, `2√2`). Structs record what was written (structs ADRs 0001 and 0002), and `π/2` and `½π` are two spellings of one value, so a struct for the value would either duplicate the tree or throw the spelling away. Compute already keeps its canonical forms as private views (bigint rationals, `termsOf`), and this is one more. It settles `√2·√2 = 2` (the friction in "evaluateExact falls back to an approximate value", 2026-11-08), `(√2)² = 2` without a tolerance in `holds`, and the two shapes of key-point labels in "Key points of a curve".
  - **A result with conditions is `{ node, where: Condition[] }` from compute, not a new struct kind.** `Condition` (#191) can already say everything needed (`x ≠ 0`, `k ≥ 0`, "any of these"). When an app wants the whole result as math, `and(eq(y, 1/x), ne(x, 0))` writes it with existing nodes, and a set-builder's own `conditions` hold a family's. A struct field for conditions would have to be on every kind, and every walk and printer would have to respect it. Operations that lose a condition (`cancel`, `solveFor`, `solveSet`) get a form that returns it, and their plain forms stay as they are. This answers the frictions in "Solving for a variable, and graphing implicit equations" (2026-11-08: `xy = 1` drops `x ≠ 0`), "Periodic solutions as set-builders" (`k ≥ 0`) and "Key points of a curve" (solutions checked against the float).
- **Alternatives**:
  - An `irrational` struct kind (`{ coefficient, pi, radicand }`): exact by construction, but a second way to write `π/2` beside the division the parser builds, which is the problem structs ADR 0001 removed for minus and `±`.
  - A `conditions` field on `Relation`, or a `conditional` kind wrapping any node: makes a condition impossible to drop by accident, but every operation would have to carry it through, and the parser would never build one.

### 2026-11-22 — Code review fixes on the structs redesign

- **Structs**: `Apply<"add">` and its terms, `Rational`, `Approximate`, `Context`, `grouped`, products' `MultiplyStyle`; `toDebugString`, `writeStrand`, the playground's LaTeX printer, `validate`, `contextKey`; compute's `product` and `compileCurve`; the graphing calculator and explorer
- **Task**: Fixes from the code review of #178's integration branch.
- **Affordances**:
  - How a later term of a sum is written (after `+`, `−` or `±`, and what's written after the sign) is now one structs function, `spellSumTerm`, as `spellRational` is for numbers. Three printers had each worked it out, and differed in small ways (the LaTeX printer special-cased `afterPlus`, `writeStrand` had its own `oppositeOf`). With the decision in one place, each printer only says how it writes the three joiners.
  - `isNegative(rational)` and `functionsOf(context)` replace `numerator.startsWith("-")` and `functions ?? defaultFunctions` in every package. Small, but each was a fact about the representation (how a numerator is stored, what the default is) repeated outside structs.
  - compute's `relationsOf(condition)` (it was `compileCurve`'s private `relationsIn`) answers the friction in "`and`, `or` and `not` over relations" that the graphing calculator walked conditions with `visit` itself.
- **Decisions**:
  - **An unsigned product prints in textbook form** (ADR 0002 rule 2). `toDebugString` writes factors side by side where that reads unambiguously (`2x`, `2πr`, `2(x + 1)`, `2sin(y)`) and with `·` otherwise (`2 · 3`, `x^2 · y`, `1/2 · x`, `sin x · y`, `x · sin(y)`), and the LaTeX printer does the same (`\sin x \cdot y`). `sign: "implicit"` prints the same way, so it no longer prints ambiguous text such as `1/2x`, `2xcos(x^2)` or `x^2y`; it still records what was typed, and `writeStrand` still writes it. compute's `product` no longer records `implicit`: its results have no sign, which is the point of the rule.
  - **`writeStrand` writes curly brackets as parentheses**, for grouping and for a tuple's own `brackets`. Braces read back as a finite set, so `{x}` changed the value; `(x)` reads back as the same value and only the brace spelling is lost. Reading curly grouping back would need a grammar change (owner boundary).
  - **`grouped` is read in more places than ADR 0002 rule 6 and the glossary said.** Besides printers and source maps: the sum-flattening rule (the `add` builder, compute through it, `validate`'s new `nestedSum`, and parsing's `joinOperation` for any associative operator), and four parselet reads, each where brackets end what a construct reads: `3(½)` isn't a mixed number, `(x)₁` isn't a subscripted symbol, `(1 < x) < 3` isn't one chain, and `a + (−b)` isn't `afterPlus`. The last only decides style, but removing it changes what `parseStructs` returns, so none were removed; the glossary now states the rule. ADR 0002's rule 6 is accepted and left as written; it should be amended by the owner.
  - **Numbers in exponent form are accepted.** `approximate(1e-7)`, `approximate(1e21)`, `approximate("2.50e3")` and builders given `1e-7` store plain digits, with the significant digits of the mantissa. compute had its own `plainDecimal` for exactly this; it's gone. A mantissa or decimal passed as a number (`scientific(1.5, 2)`) throws the `SyntaxError` other malformed literals throw (see #186's entry).
  - **`validate` checks the stored forms**: `nestedSum` for a sum that isn't grouped directly inside a sum, and `unreducedRational` for a rational that isn't integers in lowest terms over a positive denominator. A rational with malformed digits is reported rather than thrown on.
  - **`contextKey` drops style only on nodes**, keying a context's variables' symbols and domains with `keyOf`. It had dropped every field named `style`, so an operator with the id `style` was lost from the key.
- **Friction**:
  - The apps show symbols in messages with `toDebugString`, which isn't meant for users but is the only text spelling structs has. The explorer still labels rows with variables' scope keys (`For x_1`, `d/dx_1`), because its sections pass names, not symbols, to compute; a display spelling for a symbol (`x₁`) would belong in structs or a printer, not the app.
  - `endsClosed` in `toDebugString` lists which printed nodes end where their text does. It's printer knowledge `writeStrand` has its own version of (`Binding`), and the two can disagree.

### 2026-11-22 — Exact numbers in compute (#194)

- **Structs**: `Rational`, `Approximate`, `Apply<"add" | "negate" | "multiply" | "divide" | "power" | "root">`, `Constant` (π); compute's `exactNumber`, `evaluateExact`, `holds`, `solveSet`, `elementsBetween` and `compileKeyPoints`; strands' `writeStrand`
- **Task**: carrying out the first decision in "Exact irrationals and results with conditions". `exactNumber.ts` holds compute's exact number, a sum of terms `q · πᵏ · √r`, and `exactNode`, the one writer back to a struct. `exactNumber` evaluates into it; `exactValue` is now its rational-only view for the callers that work in rationals (`restrictions`, `solveSet`'s checks, `dense`). `holds` compares exact numbers with no tolerance, so `(√2)² = 2` holds and `(√2)² = 2.0000001` doesn't. The trigonometric table answers at multiples of π/6 and π/4 (`sin(π/4)` is `√2/2`), and arcsin, arccos and arctan answer at those values. Key points, `solveSet`'s finite sets and `elementsBetween` write their numbers with `exactNode`, so the graphing calculator labels the turns of `2 sin x` as `(π/2, 2)` and `(−π/2, −2)`, and an irrational value at a key point (x³ − x − 1 at `√3/3` is `−1 − 2√3/9`) is now given.
- **Affordances**:
  - Keeping the value out of structs made it small: the type is an array of plain terms, and nothing in structs, strands or the apps had to learn it. The writer only needed builders that already existed (`divide`, `negate`, `sqrt`, `power` of `constants.pi`), and every shape it writes validates and reads back equal through `writeStrand`, which the strands tests now check for each spelling.
  - Distinct `πᵏ√r` are linearly independent over the rationals, so "is this 0?" is "are there terms left?" once like terms are merged. Equality needs no tolerance at all; only the sign of a sum of several terms (`1 − √2`) is read from floats, and given up when it's too near 0 to tell.
  - Rewriting `exactValue` as a view of `exactNumber` kept every caller that wants a rational unchanged.
- **Friction**:
  - `evaluateExact`'s return type widened from `Rational | Approximate` to `Node`, so "is this exact?" is now `kind !== "approximate"`. The graphing calculator asked `kind === "rational"` to choose between `=` and `≈`, which still typechecked but would have shown `≈` beside `√2`. A union of the shapes the writer makes would be precise but long; a type for it would be a second spelling of what `validate` checks.
  - `toDebugString` writes the negation of a fraction as `-(π / 2)` and a square root as `root(3, 2)`, so test strings read worse than the structs they check. Neither is wrong for a debug printer.
  - The rule "a rational term first keeps its sign, a later one is subtracted" needed no code in the writer: `add` with a negative rational term is already written as subtraction by every printer, the #187 payoff.
- **Decisions**:
  - Spelling, agreed with the owner: the rational part first, then roots, then π (`1 + √2`, `2 + √3 + π`); π before a root inside a term (`π√2/4`, since `√2π` reads as π under the radical); the minus outside a fraction (`−π/2`); and irrational results always as fractions, while a rational result keeps compute's usual carrying of decimal style.
  - πᵏ allows negative k, so `2/π` and `3/(2π)` are exact. A sum in a denominator (`1/(1 + √2)`) stays inexact, as the issue says; rationalizing it is possible but not needed yet.
  - Square roots of a rational are found by trial division up to a radicand of 10¹⁰; past that only a perfect square is exact.

### 2026-11-22 — Results that hold under conditions (#195)

- **Structs**: `Condition`, `Relation`, `SetBuilder` (its `conditions`), `FiniteSet`, `Apply<"and">`; compute's `cancelWhere`, `solveForWhere`, `solveSetWhere`, `conditionOf` and `compileKeyPoints`; the explorer
- **Task**: carrying out the second decision in "Exact irrationals and results with conditions". `cancelWhere`, `solveForWhere` and `solveSetWhere` give their plain form's result with `where`, the conditions it holds under; the plain forms call them and drop it. `cancel` loses a factor's `≠ 0` when it leaves no copy in the denominator; `solveFor` loses each non-number coefficient it divides by and each square root's radicand `≥ 0`. `solveSet` puts what a family needs of its integer in the set-builder's own `conditions`, so `sin(x²) = 0` is `{√(kπ) | k ∈ ℤ, k ≥ 0} ∪ {−√(kπ) | k ∈ ℤ, k ≥ 0}`, and leaves out a finite solution where the equation has no value (`x²/x = 0` has none), which also let it solve `u/w = 0` as `u = 0`. The explorer shows "where x ≠ 0" beside a cancelled and a solved form. Key points no longer check solved zeros against the float.
- **Affordances**:
  - `Condition` (#191) already said everything needed, so no struct changed. A set-builder's `conditions` field, there since the first draft, was the natural home for `k ≥ 0`: `elementsBetween` already declines a set-builder with conditions, so nothing lists elements that don't exist.
  - Conditions as ordinary relations meant `holds` could test a solution against a restriction directly (`holds(x ≠ 0, { x: 0 })` is false), so leaving out solutions outside the domain was `restrictions` and `holds`, both existing.
  - Solving a linear condition for its symbol reused `polynomialOf` and the exact numbers of #194: `kπ ≥ 0` has the coefficient π, whose sign `exactNumber` knows, so it becomes `k ≥ 0`.
- **Friction**:
  - Solving `x/|x| = 0` correctly as "no solutions" took away the corner of `|x| − 1` as a key point, which had only been found because the old `solveSet` couldn't solve it and the curve was sampled. Turns now also come from where the slope has no value (its restrictions' boundaries), each checked against the curve as before.
  - The issue writes `{±√(kπ) | k ∈ ℤ, k ≥ 0}`; the set is two set-builders, one per sign, as `solveSet` built it before. A `±` element would read better but has no float value, so `elementsBetween` and the evaluators would each need to split it.
  - `toDebugString` writes a solved square root's radicand as polynomials come out (`−x^2 + 16 ≥ 0`), not as written (`16 − x²`). The condition is right; its spelling follows compute's polynomial order.
- **Decisions** (with the owner):
  - Separate `…Where` functions, not an option that changes the return type.
  - A condition linear in one symbol is solved for it (`x ≠ −1`); anything else stays as written (`x + y ≠ 0`, `−x² + 16 ≥ 0`). One with no symbols is left out when it holds.
  - The plain `solveSet` changes too: it leaves out solutions outside the equation's domain, since keeping `x = 0` for `x²/x = 0` was wrong, not a lost condition.
- **Obsoletes**: the frictions in "Solving for a variable, and graphing implicit equations" (2026-11-08) that `xy = 1` drops `x ≠ 0`, in "Periodic solutions as set-builders" that `{±√(kπ)}` needs `k ≥ 0`, and in "Key points of a curve" that solutions are checked against the float.

### 2026-11-22 — Cleaning up structs and compute after the redesign

- **Structs**: `Apply<"add" | "negate">` and the canonical shapes, `Rational` and `RationalStyle`, `toDebugString`, `mapNodes`, `substituteAll`, `freeSymbols`, `validate`; compute's walker, polynomial view, arithmetic, limits, exact numbers and solution sets
- **Task**: an internal pass over both packages for remnants of the old design, duplicated rules and slow paths, keeping the exported API. Two exports were added because each replaced a copy in compute: `canonicalShape` and `oppositeOf`.
- **Affordances**:
  - ADR 0001's two canonical rules were restated in four places (the `add` and `negate` builders, `validate`'s `nestedSum` and `negatedLiteral`, and compute's `mapChildren`). They're now two tests in structs' `canonical.ts` that the builders and `validate` read, plus `canonicalShape`, which compute calls after rebuilding an `apply`. compute's copy had compared lengths after rebuilding, so a one-term or empty sum inside a sum stayed nested; it no longer can.
  - Style holding only formatting paid off again. `spellRational`'s notation says whether a number prints with a `/` or ends where its digits do, so the printer no longer prints a number again to look at its text. Which number a decimal, percent or scientific notation writes the digits of is one function, `writtenDecimal`, read by both `spellRational` and `validate`.
  - Plain readonly nodes made batching easy: `replaceEach` copies each object on a set of paths once, so `mapNodes` and `substituteAll` changing every term of a long sum are linear rather than quadratic.
  - compute's `exactValue`, the rational-only view kept for callers when exact numbers arrived (#194), is gone. Its callers read exact numbers directly, which also let `solveSet` solve `u^√2 = 0`.
- **Friction**:
  - compute's limits reasoned about powers and roots by hand and disagreed with `realPower`: `x^(1/3)` at −∞ had no value, `x^(−2/3)` at 0 had sides that differed, and a root of index 5/2 had a limit at 0 from the left. Both cases now share one `fixedPower` rule built on `RealExponent`, with tests for each. The rule had been written once for evaluation (#189); limits were a fifth copy nobody had found.
  - `simplifyArithmetic` tried all 13 simplifications on every node, and `compareBases` printed both bases with `toDebugString` on every sort comparison. Simplifications are now looked up by operator, and a factor keeps its printed text. Compute's tests went from about 613 ms to 566 ms. The audit measured about a quarter less time on a workload of expanding, factoring and combining large polynomials.
  - `elementsBetween` wrote every element's exact spelling on every frame of a graph, which was most of the time of `compileCurve` on `tan x` over ±1000. Spellings are now remembered by set and integer: about 11 ms per frame before, 1.6 ms after the first.
  - Left as they are: compute's `evaluate.ts` (a test-only evaluator that repeats `compileFloat`'s operator switch, but interprets rather than compiles, which suits its many one-off calls); `limCall`'s per-function cases; and the `ContextApply` typing, which would change the exported types.

### 2026-11-23 — Finding written numbers for dragging and sliders

- **Structs**: `Rational` and `RationalStyle`, structs' `children`; strands' `StructsParseResult.rangeAt`
- **Task**: the input's `numberDragging` plugin (input ADR 0032) needs every number written in digits, with the beads it was written with, so a drag can replace them. The graphing calculator's sliders need the beads of the number on the right of `a = 3` for the same reason.
- **Affordances**:
  - `rangeAt(path, root)` gave each node's beads straight from a structs path, so the slider's whole lookup is `parsed.rangeAt(["operands", 1])`, in place of searching the beads for the first `=`.
  - `children` walked every node of a result or a fragment without the plugin knowing any node kinds but `rational`.
- **Friction**:
  - A `Rational` doesn't say on its own whether it was written in digits: an integer has no style, a fraction `1/2` has none either, a minus folded into it (`-2`) leaves no trace, and `grouped` brackets are part of its range. The plugin settles it by reading the chars in its range against a pattern (digits, one point, a leading minus), which is a second, syntactic reading of what the parser already knew. compute's `spellRational` gives the notation, but the input doesn't depend on compute. A `written: "digits"` style, or a `notation` that's always set, would let both callers ask the struct.
  - A matrix with an empty cell doesn't parse, and its numbers aren't in any fragment, so they can't be dragged until every cell is filled.
  - Writing a number back where it was parsed from needed the parse to check it: a negative base of `2^x` written as `−3` parses as `−(3^x)`. The input's `replaceNode` compares the reparsed tree with the old one with the node replaced, using structs' `equals`, which ignoring style made exactly right: brackets it adds only change `grouped`. Subtraction folding its minus into the number (`2−3` is `2 + (−3)`, with the `−` in the number's range) made the `−` to `+` flip natural, since the dragged node is the signed term. The check is structural, so `2+3x` with −1 stays `2+−1x`: `2−1x` subtracts the product `1x`, a different tree with the same value.

### 2026-11-25 — Function definitions as binders (#207)

- **Structs**: `Relation`, `Call`, `SymbolNode`; `binderOf`, `outsideOf`, `freeSymbols`, `substituteAll`
- **Task**: make `f(x, y) = x² + y²` bind `x` and `y`, so semantic styles (#204) can color them as parameters and every walk that respects binders treats them as bound.
- **Affordances**:
  - Binders seen in one shape through `binderOf` paid off: one new case, and `freeSymbols` and substitution, including renaming a parameter that would capture (`a ↦ x` in `f(x) = x + a` gives `f(x₁) = x₁ + x`), followed with no changes of their own.
  - Bound symbols are given by path, so a binder can bind symbols that aren't its direct children: a definition binds `["operands", 0, "args", i]`.
- **Friction**:
  - `outsideOf` had assumed every bound symbol is a direct child, so the whole left call `f(x, y)` counted as outside the binder and its `x` and `y` came out free. It now descends into a child that holds a bound symbol deeper down and gives that child's other parts (here, the name `f`) as outside. Paths from `outsideOf` can now be longer than one child step.
  - A definition is recognised by shape, not by a struct of its own: any `=` with `f(x, y)` on the left is a definition, so the equation `f(x) = 3`, meant as "where does f equal 3", also binds `x`. Today nothing distinguishes the two readings.
  - The function's own name stays free (`freeSymbols` of `f(x, y) = x + y + z` is `f`, `z`), so a definition doesn't hide what it defines from callers that look for free names.
- **Alternatives**: a `definition` node (name, params, body) would say what it is and keep `Relation` a plain relation, but strands, the printer, `validate` and compute would each need a new kind, and the same text would parse differently depending on whether it's read as an equation or a definition. Recognising the shape in `binderOf` keeps that choice open.

### 2026-11-25 — Walking located nodes for semantic styles (#206)

- **Structs**: structs' `children`, `NodeKind` and `NodeOf`; strands' `StructsParseResult.nodes()` and `LocatedNode`
- **Task**: give plugins' stylers (input ADR 0035) every node of the parse with its beads, in reading order, narrowed by kind, so a styler can tag `parsed.nodes("symbol")` without walking the tree or looking up ranges.
- **Affordances**:
  - `children` already gave every child with its path steps, and the parse already knew which nodes had ranges of their own, so `nodes()` is one walk over the source maps `rangeAt` and `nodeAround` use. `nodeAround` now returns the same located objects, `parent` included.
  - `NodeOf<K>` made narrowing by kind a one-line overload: `n.node.name` typechecks on `nodes("symbol")`.
- **Friction**:
  - `children` lists a node's children in struct order, not reading order: a derivative's body comes before its variables, and a limit's body before its variable. `nodes()` sorts each node's children by where their beads start. Two children in different slots of one bead (a radical's index and radicand) can't be ordered that way without the bead type's layout, which strands' parse doesn't consult, so they keep `children`'s order: `∛x` lists `x` before `3`.
  - A node with no beads of its own (a square root's implied 2) has to be left out, and a node inside one skips it for its `parent`. Nothing in the struct says a node was implied; only the parse's source map knows.

### 2026-11-25 — What binds a located symbol (#212)

- **Structs**: `binderOf`, `Binder`, `equals`, `nodeAt`; strands' `LocatedNode.boundBy()`
- **Task**: give each located symbol its binder and its index among the binder's bound symbols, so the `parameters` styler in the input can tag `param="<index>"` on every bound symbol, where it's bound and where it's used.
- **Affordances**:
  - `binderOf` giving bound symbols and body as paths made the lookup a walk down the symbol's own path: at each binder on the way, the symbol is bound if its path ends at one of the bound paths, or goes into a body and the symbol `equals` a bound one. The innermost such binder wins, so shadowing (`(x, y) ↦ (y ↦ x + y)`) came for free. Function definitions from #207 needed nothing of their own.
  - The index among `bound` is the parameter position directly, for every kind of binder.
- **Friction**:
  - A symbol in a bound symbol's subscript (the `i` of a bound `xᵢ`) sits under a bound path without being the bound symbol, so the walk has to tell "at a bound path" from "inside one" and leave the latter to outer binders.
  - Nothing in strands' default grammar writes lambdas, limits or set-builders, so testing them needed parselets made for tests (`bindersGrammar` in strands' fixtures). The function in a call (`f` in `f(x)`) has no beads of its own in the parse, so it isn't a located node at all.

### 2026-11-25 — A node's own beads and its brackets (#208)

- **Structs**: `Derivative`, `Apply` (`add`, `negate`, `multiply`), `Relation`; strands' `LocatedNode.own` and `.brackets`
- **Task**: give each located node the beads no child accounts for (`own`, such as `+` and `=`) and its brackets, so a styler can tag operators and brackets apart from what's in them.
- **Affordances**:
  - Brackets are style on the node they're around, not a node of their own, so a node's range and the range inside its brackets already say which beads are brackets: `((x))` is one symbol whose brackets are all four parens.
  - A derivative's `d`s fall out as own beads with no derivative-specific code: its body and variable have ranges, and what's left in the fraction bead's slots is the `d`s.
- **Friction**:
  - Strands has no derivative parselet yet, so the test for `dy/dx` builds one: it parses the fraction's slots as implicit products `d·y` and `d·x` and takes the second factors. That the core still finds ranges for `y` and `x` inside products that aren't in the result was handy but surprising.
  - `a+b−c` is `add(a, b, negate(c))`, so the `−` is the negation's own bead, not the sum's. A styler that tags a sum's signs as "operators" misses subtraction unless it also tags negations.
  - Own beads must look into the slots of a bead that holds a child, since the `d` of `dy/dx` sits beside `y` in the numerator. The bead with slots (the fraction itself) isn't counted, so a division's own group is empty: there's no bead for the fraction bar alone.

### 2026-11-25 — Bracket depth for rainbow brackets (#215)

- **Structs**: `grouped` and bracket style on nodes, tuples; strands' `LocatedNode.brackets` and `.parent`
- **Task**: tag every bracket with how many pairs it's nested in, counting through slots, so a stylesheet can draw rainbow brackets.
- **Affordances**:
  - Because brackets are style on the node they're around, a node's `brackets` runs are its pairs, outermost first on the left and last on the right, so `((x))`'s two pairs come from one node with no special case. Depth is the pairs of every `parent` plus the pair's place in its own run.
  - `parent` skips nodes without beads of their own and crosses slots, so brackets in a fraction's numerator count the pairs around the fraction with no slot-specific code.
- **Friction**:
  - A function call's parentheses, as in `f((x))`, aren't brackets of any node but the call's own beads, so they don't count toward depth and aren't tagged. An interval's brackets are its own beads too. A styler wanting every bracket-like bead would have to recognise those by node kind.

### 2026-11-25 — Upright names from the parse (#210)

- **Structs**: `Constant`, `SymbolNode.subscript`, `Call`, `Apply` (`divide`, `multiply`, `power`); structs' `Context` (`functions`, `indexed`); strands' `LocatedNode`
- **Task**: the input's built-in `uprightNames` styler sets function names, constants other than `e` and `i`, subscripts of symbols the context doesn't index, and a derivative's `d`s upright.
- **Affordances**:
  - Known functions are constants, so `sin`, `log` and `π` are one case: every constant but `e` and `i`. The name parselet already gave a function's constant its own range in `sin x`.
  - A subscript is a child of its symbol at `["subscript"]`, and `Context.indexed` lists the symbols whose subscripts are indices, so "descriptive or index?" is one lookup on the symbol's name.
- **Friction**:
  - Strands has no derivative parselet, so `d/dx` parses as a division of `d` by the implicit product `d·x`. The styler recognises that shape (a numerator that is or starts with `d`, over a product starting with `d`) and tags those `d` symbols, and tags `own` of a `derivative` node for when a grammar gives one. Telling `d/dx` from "d over d times x" by shape is a guess a `derivative` struct would make unnecessary.
  - A function called with required parentheses (`lcm(a, b)` with `lcm` declared) had no range for its name, unlike `sin x`, so its symbol wasn't located. The name parselet now gives it one.
  - `e` and `i` are constants or symbols depending on the context, and `x_i`'s subscript is the constant `i` unless `i` is declared. With `uprightLetterConstants` on, an index `i` inside an indexed symbol's subscript is set upright as the imaginary unit, since the parse can't tell them apart.
  - `sin` with no argument yet doesn't parse and leaves no fragment, so it stays italic until its argument is typed. That's the error recovery #205 is about.

### 2026-11-25 — Marking the occurrences of the variable at the caret (#214)

- **Structs**: `SymbolNode`, binders as structs' `binderOf` sees them (function definitions, lambdas); strands' `LocatedNode.boundBy()` and `parsed.nodes("symbol")`
- **Task**: with the caret beside a symbol, tag every occurrence of the same variable: the symbols bound by the same binder, or the free symbols of its name.
- **Affordances**:
  - `boundBy()` returns the same located binder object for every symbol it binds, so "same variable" is a reference comparison on `binder` plus the `index`, with no path arithmetic. A bound `x` and a free `x` are told apart with no name-shadowing logic in the styler.
  - `parsed.nodes("symbol")` narrows to `LocatedNode<SymbolNode>`, so `n.node.name` typechecks without a cast.
- **Friction**:
  - A declared function's name (`f` in `f(x)` with `f` in the context's `functions`) is a constant, not a symbol, so the caret on it marks nothing, even where `f` appears more than once. Whether a function name should match its other occurrences like a variable is left open.

### 2026-11-25 — Which binder binds a symbol moves into structs

- **Structs**: `binderOf`, the new `bindingAt` and `Binding`; strands' `LocatedNode.boundBy()`
- **Task**: strands worked out "the innermost binder of a symbol's name wins" itself, walking structs paths through `binderOf`. That's scoping, which belongs with `freeSymbols` and `binderOf`, so it's now structs' `bindingAt(root, path)`, and `boundBy()` only maps the binder's path to a located node.
- **Affordances**:
  - `binderOf` gives each binder's bound symbols and body with their paths, so finding the binder of a symbol at a path is a prefix check against those paths at each node the path goes through, with no case per binder kind.
- **Friction**:
  - `freeSymbols` walks down carrying the bound symbols, and `bindingAt` walks a path checking prefixes, so the scoping rule is written twice in structs, though now side by side. A single scope walk that both could use would keep them from drifting.

### 2026-11-26 — Showing structs as boxes on the examples canvas

- **Structs**: every node kind, as `toDebugString` and a generic tree view see them; the builders (`add`, `multiply`, `eq`, …) as a TypeScript scope
- **Task**: the canvas example (`apps/examples/src/components/canvas`) draws a struct as nested rectangles, and lets you write one as JSON, as builder calls, or a mix, type-checked against `Node`.
- **Affordances**:
  - Every node is plain data with a string `kind`, so the tree view needs no case per kind: a field holding a node or an array of nodes is a child, anything else is a property. It will keep up as structs change.
  - Because the builders take `NodeLike`, JSON and builder calls mix freely (`add(multiply(2, "x"), { kind: "symbol", name: "y" })`), and annotating the expression as `Node` gives completions for `kind` values and their fields while typing JSON.
- **Friction**:
  - A builder given a wrong argument still returns a node (`add(…, { kind: "symbl" })` prints as `2x + undefined`), so a type error is the only warning. A `validate` call on the result would catch it at run time; the canvas doesn't yet show `validate`'s problems.
  - Strands and structs both export `fraction`, `matrix`, `system` and `limit` (a bead type and a builder), so the two can't share one scope; the canvas gives strand code and struct code separate scopes.

### 2026-11-28: Writing a reference doc comment for every struct export

- **Structs**: every builder, node and style type; `fraction`/`rational`/`mixed`, `withStyle`, `mapNodes`, `toDebugString`, `Binding`; as used by compute's functions, strands' parselets and input's stylers
- **Task**: rewrite the doc comment of every public export in structs, compute, strands and input for the generated reference, with a compiling example where one helps. Details are in [`docs/api-notes/2026-11-28-doc-comment-pass.md`](../api-notes/2026-11-28-doc-comment-pass.md).
- **Affordances**:
  - Each style interface documents itself the same way: when a field is left out, the node is written the default way, and the field names the other way. Because no field ever names the default (structs ADR 0002), every style comment has the same shape, and readers learn it once.
  - `NodeLike` kept examples short: `add(multiply(2, "x"), 3)` fits in a doc comment, where `integer()` and `symbol()` everywhere wouldn't.
  - Sums as one `add` node with negated terms (structs ADR 0001) made `combineLikeTerms`, `collect` and `expand` easy to describe, since "each sum" is unambiguous.
  - Located nodes' `boundBy()` made `caretMatches` and `parameters` easy to explain: matching a bound variable's occurrences is one comparison.
  - A radical's `showIndex: true` for a written index of 2 kept `√` and `²√` apart, with the typing recorded in style.
- **Friction**:
  - `fraction(2, 4)` is typed `Rational | Apply<"divide">` because a zero denominator gives a division (ADR 0003). That's right for parsed input, but code that builds fractions from literals has to narrow first. `spellRational(fraction(-2, 4))` doesn't typecheck, so an example had to change.
  - The same fraction bead parses to a `rational` or a `divide` depending on its values, so anything downstream that wants "the fraction" checks both.
  - There's no plain-math printer. `toDebugString` writes `root(2, 2)` and `x^2`, while docs write `√2` and `x²`, so every example's `// →` result is written by hand and can drift. A `toMathString` would let docs and tests agree.
  - A Leibniz derivative typed as a fraction parses as `divide(multiply(d, y), multiply(d, x))`, not a `derivative` node, so `uprightNames` pattern-matches `apply` nodes to find the `d`s. Every consumer that cares about derivatives would have to repeat that.
  - A relation stores its operands and operators as parallel arrays, so `relationParselet` rebuilds the whole chain to append one link. A list of `{ operator, right }` links would make that a push.
  - `joinOperation` compares styles with `JSON.stringify`, which depends on key order. It works only because the builders write styles in the same order every time.
  - `mixedNumberParselet` calls `spellRational` to recover the numerator and denominator that `fractionParselet` just turned into a value and scale.
  - Builder variants attached as methods (`multiply.implicit`, `call.bare`) show in the reference as properties of a constant, not as functions with their own signatures. Builders attach style three different ways in all.
  - The 18 node types' `kind` fields each needed a near-identical comment ("Identifies the node as …"). A generator could document discriminants on its own.
  - Two `Binding` types clash: the set-builder's isn't exported, so `SetBuilder`'s page can't link it.

### 2026-11-28: Deciding structs' public surface (Wayfinder: a smaller public API)

- **Structs**: every export; the `…Style` types, `constant`/`constants`, `rationalFromBigInts`/`rational`, `isKind`, `divide.fraction`, `canonicalShape`/`mapNodes`
- **Task**: decide which of structs' 162 exports stay public under ADR 0004 ([Structs' target surface](https://github.com/PullJosh/bamboo-math/issues/223)). 121 stay.
- **Affordances**:
  - Discriminated `kind` fields make most narrowing helpers unnecessary: `isKind(n, "symbol")` adds nothing over `n.kind === "symbol"`.
  - Styles live on the node, so `Apply<"multiply">["style"]` names any style type without exporting it. 25 style types could go private with no loss.
  - The node-kind interfaces are used mostly through narrowing, but as the data model they stay public as a set.
- **Friction**:
  - Building had several overlapping spellings: `constant(name, style)` beside `constants[name]` + `withStyle`, `rationalFromBigInts` beside `rational`, and `divide.fraction` beside `divide`. Each overlap made a reader ask which one to use.
  - `mapNodes` can leave a rebuilt sum non-canonical, so callers have to know to call `canonicalShape` afterward. It stays that way for now, and `canonicalShape` stays public.
  - `isNegative`/`oppositeOf` are one-liners over the signed-string numerator, so compute and strands will each carry a copy.

### 2026-11-28: Shrinking structs' entry to 121 exports

- **Structs**: the style types, `withStyle`, `apply`, `rational`, `constants`, `divide`; compute's `q.ts` and `output.ts`, strands' fraction, mixed-number and infix parselets
- **Task**: take structs' entry from 162 exports to 121 (#223, #230): the style types, duplicate builders, unused catalogs and one-line rational helpers go private, and every consumer switches to the kept path.
- **Affordances**:
  - Reading a style off its node, `Apply<"multiply">["style"]`, replaced every named style type with no loss: compute's `MultiplyStyle` and strands' `ApplyStyle` uses read the same either way.
  - `withStyle` covered every removed styled builder (`rationalFromBigInts(n, d, style)`, `constant(name, style)`), and the examples' code printer already fell back to `withStyle(constants.arcsin, …)` once `constant(…)` was gone, with no new case.
  - `isNegative` and `oppositeOf` are one line each on the public `Rational` shape, so the private copies in compute and strands needed nothing from structs.
- **Friction**:
  - `withStyle` and `apply` named their style parameters with the generic `StyleOf<N>` and `ApplyStyle<O>`, which the reference generator can't expand once they're private. Their parameters became `NonNullable<N["style"]>` and `Apply<O>["style"]`, the same types read off the node.
  - `rational(n, d)` is typed `Rational | Apply<"divide">` because a zero denominator gives a division (ADR 0003), so compute's bigint arithmetic, whose denominators are never zero, now casts where `rationalFromBigInts` returned a `Rational`. A typed overload for a known-nonzero denominator isn't possible, so the cast stays.
  - `RationalStyle` is `Grouped &` a union of notations, so the reference shows it by name on `Rational`'s page without listing its fields; the generator lists nothing for a union of shapes.

### 2026-11-28: Compute's entry down to 41 exports

- **Structs**: `Condition`, `Relation`; compute's `Solving`, `SetSolving`, `KeyPoint`
- **Task**: take compute's entry from 63 exports to 41 (#224, #234): `factor` always uses its built-in methods, `solveFor` and `solveSet` always carry `where`, and the options types and `KeyPointKind` leave the entry.
- **Affordances**:
  - Folding `where` into `Solving` and `SetSolving` was a rename: the `Where` variants already built every result with `where`, and the plain forms only dropped it. `Condition` being a node, `where: []` costs nothing on the many inputs with no conditions.
  - The examples' explorer read `where` straight off the result it already had, with no other change.
- **Friction**:
  - `KeyPoint` holds its kinds as a list, so the kind type reads off it as `KeyPoint["kinds"][number]`, not `KeyPoint["kind"]` as the decision wrote.
  - The property tests factor with one method at a time. With the `methods` option gone, they reach a private `factorUsing(methods, node, options)` that `factor` itself calls.

### 2026-11-28: Strands' parselet-authoring API

- **Structs**: none changed; strands' built-in parselets that build `Node`s (fraction, radical, matrix, system, script, name, the infix operators)
- **Task**: move strands' built-in parselets onto `bindingPowers`, `isBead`/`parseSlot` and parse's infix `operator` test, and delete the missing-left-operand parselet (#231).
- **Affordances**:
  - Parselets return plain `Node | undefined`, so swapping `consumeBead(...).parseSlot(...)` for `parseSlot(reader, bead, ...)` changed no struct code at all; every builder call (`sqrt`, `root`, `matrix`, `system`, `power`) stayed as it was.
  - `add(left, built)` taking a sum on its left as one more term meant the sum parselets only had to change where they read the sign's gap, not how they build.
- **Friction**:
  - A typed bead's slots are read off `BeadOf<T>`, which has no layout, so `parseSlot`'s address type is rebuilt from the shape of `slots` (strand, array of items, grid of items). It works for every built-in, but a structs-side or layout-side "address of a bead" type would say it once.
  - `matrix(rows as Node[][])` still needs a cast after checking that no entry is `undefined`; a builder that took `(Node | undefined)[][]` and returned `undefined` would read better at the call site, though it would be a strange builder.

### 2026-11-29: Strands' smaller entry and its outside-in tests

- **Structs**: none changed; `apply`, `add`, `multiply` built by a test grammar piece of an author's own
- **Task**: take strands' entry to 73 exports, remove `/fixtures`, and add outside-in tests that build a bead type and a grammar piece from the entry alone (#232).
- **Affordances**:
  - A third-party parselet could build any operation it wanted with `apply("binomial", [n, k])` and `apply("mod", [left, right])`, with no struct type to declare first, so the outside-in grammar piece needed nothing from structs beyond its builders.
- **Friction**:
  - An `apply` with an operator structs doesn't know is accepted silently; a typo in an author's operator name (`"binomal"`) would only show up downstream, when compute doesn't recognise it.

### 2026-12-05: solveSet's domain, factoring and order

- **Structs**: `SetBuilder` (its `conditions`), `FiniteSet`, `apply` `union`, `Relation`; compute's `SetSolving`
- **Task**: fix what the examples' explorer turned up in `solveSet`: `sin x / x = 0` listing 0, `1/(x − 2) = 0` reported as `noVariable`, `x³ − 8 = 0` unsolved though it factors, and finite sets out of order.
- **Affordances**:
  - `SetBuilder` already had `conditions` beside its bindings, so leaving 0 out of `{kπ | k ∈ ℤ}` was a matter of substituting the element into the domain's restrictions (`kπ ≠ 0`) and letting `tidyConditions` solve it for `k` (`k ≠ 0`). No new struct was needed, and the set reads exactly as a textbook writes it.
  - `factor` giving back its input by identity when it can't factor made it safe to factor first and solve the product: the product's factors are factored again, come back unchanged, and fall to the per-factor case, so there's no loop to guard against beyond `!==`.
- **Friction**:
  - `substitute` returns `Node`, so a substituted `Relation` has to be narrowed back with a `kind` check before it's a `Condition` again. A `substitute` typed `<T extends Node>(root: T, …) => T` would say the kind doesn't change, though that isn't true for every substitution (a symbol replaced by a number).
  - `finiteSet` is a list, and `union` of two finite sets is a separate `apply`, so `{0} ∪ {1} ∪ {−1}` and `{−1, 0, 1}` are different trees for one set. `solveSet` now merges and orders them itself; a structs-side normal form for finite sets (or a set equality in compute) would let every producer skip that.

### 2026-12-05: Grammar pieces write what they parse

- **Structs**: every node `writeStrand` writes (rationals and their `style`, `apply` sums, products, quotients, powers, roots, `abs`, calls, tuples, symbols, constants); `style.grouped`; structs' `children` and `PathStep`
- **Task**: turn `writeStrand(node)` into the mirror of `parseStructs`: writers carried by grammar pieces, run by a core that adds every bracket from binding powers and `grouped`, returning `{ result, issues }` (#239, root ADR 0005).
- **Affordances**:
  - `style.grouped` being one field every node shares let the core write recorded brackets for any node, whichever writer wrote it, with no writer knowing about them.
  - `children(node)` gave each child's path for free, so an issue's path is found by looking the child up in its parent, and `nodeAt` reads it back. Writers never pass paths around.
  - `spellRational` already says which notation a rational is written in, so each number writer declines the notations that aren't its own with one comparison, and the rational writer split cleanly into integer, decimal, mixed-number and fraction writers beside their parselets.
  - `spellSumTerm` kept the sum writer down to joiners: a term's sign and its opposite come from structs.
- **Friction**:
  - How tightly a node binds as written depends on its style, not only its kind: a negative rational binds like a negative, `1.2×10³` like a product, a product starting with a negative like a negative, `sin x` without parentheses like a product. So a writer's binding power is often a function of the node rather than one number, and a product's needs its first factor's, which the core works out by writing that factor aside (`bindingPowerOf`).
  - Writing needs a level parsing doesn't: a written negative binds between a sum and a product (`−2x`, but `2(−3)`), while parsing gives a leading minus a power above products, for what it takes as its operand. The writers use `(sum + product) / 2`, as `bindingPowers` suggests for levels in between.
  - Percents and scientific notation have a `style` notation but no default parselet reads them, so they're written but don't round-trip. They live with the decimal writer until a parselet reads them.
  - A writer that makes a node of its own (a sum term's opposite from `spellSumTerm`, a power's call's function) can't give a real path for an issue inside it, since the node isn't one of its parent's children; such issues take the parent's path.

### 2026-12-05: solveSet solves inequalities into intervals

- **Structs**: `Interval` (its `lowerClosed`/`upperClosed`), `constants.infinity`, `constants.reals`, `emptySet`, `FiniteSet`, `apply` `union`, `Relation` chains; compute's `SetSolving`
- **Task**: let `solveSet` solve an inequality, or a chain with one in it (`1 < 2x + 3 ≤ 7`), in one variable, so the examples' explorer can say `x ∈ (−∞, −2] ∪ [2, ∞)` for `x² ≥ 4` instead of only shading a plot.
- **Affordances**:
  - A relation being one node for every operator and every chain length meant the boundary is just each adjacent pair of operands made `eq`, and `holds` already tests a whole chain at a point. The solver never looks at which operator it has.
  - `Interval` with a closed flag on each end, and `∞` as an ordinary constant for an unbounded end, let each run of boundary pieces become one interval with no special cases beyond "the whole line is `ℝ`". The explorer's strands writers already wrote the result as math.
  - Returning the set as an ordinary set node meant the result slots into `SetSolving` beside equation solutions, with no new result type.
- **Friction**:
  - There's no normal form for a union of intervals and points: `{0} ∪ [1, ∞)` is built as written, in order, and nothing would merge `[0, 1] ∪ [1, 2]` for another producer. `solveSet` builds runs so they never touch, but a set-level normal form (as noted for finite sets above) would serve both.
  - A lone point inside a union has to be a one-element `FiniteSet`, so `{0} ∪ [1, ∞)` mixes two kinds of node for one idea, a set of reals. An interval `[0, 0]` would say the same with one kind but reads wrong.
  - `SetSolving.problem` was `SolveProblem`, which is `solveFor`'s; inequalities fail in ways `solveFor` can't (`endless`, `otherSymbols`), so the union of problem kinds is now wider than `solveFor`'s, and the explorer's `describeSolving` takes either.

### 2026-12-05: A graph draws only proven asymptotes

- **Structs**: `apply` `root` with a variable index; compute's `SpecialPoint` (its `exact`), `LimitResult`
- **Task**: stop the graph drawing asymptote lines where it was guessing. `compileCurve` now lists an asymptote only at a pole whose place is solved (a special point) and whose ±∞ limit the rules of limits find, through a new internal `provenInfinite`. Poles found by sampling still end pieces at ±∞ but get no line. The limit rules gained `ⁿ√a = a^(1/n)` for a root whose index varies, so `ˣ√2` at `0` is proven too.
- **Affordances**:
  - `SpecialPoint.exact` carrying the solved position as a node meant the proof could take the limit at `π/2` itself, not at a float near it, and `keyOf(exact)` made it easy to remember each proof across frames.
  - Rewriting a variable-index root as a power was one line, since `root` and `power` are both `apply` nodes with the same two-operand shape.
- **Friction**:
  - `findLimit`'s result can't say whether an infinite limit was proven or estimated: an estimated `∞` comes back as the exact constant `constants.infinity`, though an estimated finite limit comes back `approximate`. There's no approximate infinity, so the proof needed its own entry point into the rules instead of reading `findLimit`'s result.

### 2026-12-05: Integrals, from beads to values

- **Structs**: a new `Integral` (`body`, `variable`, optional `bounds: { lower, upper }`), its builder, `binderOf`, `substitute`, `print`; strands' integral bead and `parseRight`'s new `end`; compute's `integrate`
- **Task**: read `∫` beads as integrals, with the integrand running up to its differential (`∫ x² + 1 dx + 3`, `∫ [dx/x]`, `∫∫ xy dx dy`), and let compute integrate them, indefinite with `+ C` and definite to a value.
- **Affordances**:
  - Bounds as one optional object, rather than two optional fields, made "definite or not" a single check everywhere and kept a half-bounded integral unrepresentable. The strands parselet declines one bound alone as `unsupported` before building anything.
  - A definite integral binds its variable and an indefinite one doesn't, just as a derivative doesn't: in `∫ x dx` the `x` is still free in the result `x²/2`. `binderOf` returning a binder only with bounds let `freeSymbols` and `substitute` get both right with no other change, and `substitute` refuses into an indefinite integral the way it refuses into a derivative.
  - The leaf parselet could find the differential by peeking ahead over beads and then parse the integrand with `parseRight({ end })`, so the integrand is parsed by the ordinary grammar, operators and functions included, and a juxtaposition after the differential (`∫ x dx · y`) is the ordinary product.
  - The compute evaluators (`compileFloat`, `evaluateExact`, `evaluationProblems`) took a definite integral exactly as they take a limit: one more `case` each, calling `integrate`.
- **Friction**:
  - There's no struct for an arbitrary constant. `C` is an ordinary symbol under a fresh name, returned beside the value, so `(x + C)/2` can't be simplified to `x/2 + C` the way a calculus class would, and two integrals' constants don't merge. A constant struct would allow that "C arithmetic", but it would need a range (any real, any integer) and rules for absorbing terms into it, which nothing else uses yet.
  - The differential look-ahead has to know which letters start a multi-letter name, so `∫ dx` isn't read inside `sindx`. Parselets see the context's functions but not a grammar's declared multi-letter symbols or an app's custom infix operators, so a symbol named `dt…` or an operator the look-ahead doesn't know can end an integrand in the wrong place.
  - Built results came out in shapes no student writes (`3(x³/3)`, `−x^(−1)`, `½ · (x − sin 2x/2)`). Compute has `tidied` for like terms and arithmetic, but nothing that writes a rational multiple of a product as a fraction bar, distributes a number into a sum, or writes a negative power as a quotient; `integrate` has its own pass for that. A shared "textbook form" pass would serve `differentiate` too.
  - `evaluateExact` has no exact value for `ln 2` or `arctan 2` (they're `inexact`), so a definite integral works out the parts that are exact and keeps the rest as written, and needed its own rule for `ln e`.
  - Writing an integral back to beads needed nothing new: the integrand is written inline at the level of a sum, since the parselet reads it up to the differential across `+` and `−`, and the integral binds like `sin x`, so a power of one is bracketed. The product writer only had to learn that an `∫` bead can follow a factor with nothing between them, as a letter can.

### 2026-12-05: Graphing integrals quickly

- **Structs**: `keyOf`, `Integral`, `Node` trees as compiled by compute's `compileFloat`
- **Task**: make every graphable definite integral quick to plot: no antiderivative (`sin(t²)`, `e^(−t²)`), improper ends (`1/√t` at 0, Γ out to ∞, erf from −∞), and outer variables in the integrand (`∫ cos(xy) dy`).
- **Affordances**:
  - Trees are never changed once built, so `keyOf` could remember each part's key in a `WeakMap` with no invalidation: keying a limit's point, or a tree built from parts keyed before, became nearly free, and it took caching limits at breaks off the profile.
  - The breaks of an integrand came out of `solveSet` as exact sets (`{π/2 + kπ | k ∈ ℤ}`) once per integral, so each call only had to list the elements between its bounds in floats.
- **Friction**:
  - Nothing says which functions are continuous on their domains, so compute keeps its own list (sin, cos, ln, …) to take a limit at a break as the value there. A property on each function constant would let new functions join without touching compute.
  - `compileFloat` takes one variable's value per call; an integrand with outer variables needed `compileFloatOf`, taking an array, so that a quadrature calling it hundreds of times per point allocates nothing.

### 2026-12-12: Showing every example's result in the reference docs

- **Structs**: `toDebugString`, `visit`, every node kind as JSON; strands' `writeStrand` and `serializeLatex`
- **Task**: run the structs and compute examples (now `packages/*/examples.md`) when the docs build, and show each result as math, or as `toDebugString` and JSON.
- **Affordances**:
  - Structs are plain JSON, so a result can be printed whole with `JSON.stringify` and still be exactly what the package returned. Nothing had to be adapted to show it.
  - `writeStrand` returns what it could write together with the parts it couldn't, so a page can tell the reader which kind (`relation`, `derivative`, …) has no writer yet, without guessing.
- **Friction**:
  - Structs has no `isNode`. A page has to tell a struct (drawn as math) apart from other values, but plenty of values have a `kind` too: compute's problem records (`diverges`, `noValue`), and an example's own rows such as `{ path, kind: node.kind }`. The docs keep their own list of node kinds, as the playground did. That list goes stale whenever a kind is added. An exported `isNode(value)`, or a `nodeKinds` set, would keep it in step.
  - `toDebugString` throws (a `TypeError` from deep inside) when the value only looks like a node: an object with a node's `kind` but none of its fields. A debug printer could say what it got instead.
  - Of the 569 nodes the examples produce, `writeStrand` wrote 399 in full. It has no writer for relations, derivatives, limits, intervals, set-builder sets, finite sets, approximate numbers, matrices, vectors, systems, lambdas, set operations, logic, `mod`, `choose`, factorial, or the constant `i` and the number sets. It also writes `x − 3 − (−y)` as `x-3--y`. So the compute page shows about 50 results as `toDebugString` for now.

### 2026-12-12: Writing every example result back to beads

- **Structs**: `Relation`, `System`, `FiniteSet`, `SetBuilder`, `Lambda`, `Derivative`, `FunctionDerivative`, `Limit`, `Approximate`, the `union`/`intersection`/`setDifference`/`factorial` applies, the number-set constants; strands' writers
- **Task**: give strands a writer for every kind the reference examples return, so none is shown as `toDebugString` text.
- **Affordances**:
  - Each writer is a few lines: the core brackets children by binding power, so a relation, a factorial or a set operator only says how tightly it binds and where its operands go. `(n!)!`, `(x↦x²)+3` and `A∩(B∪C)` came out right with no special cases.
  - `Relation` holds a chain's operators beside its operands, so `1 < x ≤ 3` is written as one chain, as typed, not two relations joined by `and`.
  - A derivative's `style.notation` says how it was typed, so `dy/dx` stays one fraction inside `2y · dy/dx`, and `d²/dx² x³` stays an operator.
- **Friction**:
  - Writers came before parselets for limits, derivatives, primes, set-builders, lambdas, set operators, the number sets and approximate numbers (ADR 0005 allows this). What they write reads back as something else, or as `unsupported`: `dy/dx` as a quotient, `{x | x > 0}` as nothing, `0.333` as an exact decimal. These need parselets before a result can be pasted back into an input.
  - `n!!` reads as a double factorial in most textbooks, so the factorial of a factorial is bracketed. Structs has no double factorial.
  - The LaTeX serializer can't tell a set-builder's bar from an absolute-value bar, both being the char `|`, so the bar is written `|` and not `\mid`, and KaTeX sets it without space.
  - Still unwritten: intervals, matrices and vectors, `and`/`or`/`not`, `mod`, `choose`, the dot notation for derivatives (written with primes), and scientific notation for approximate numbers (written as plain decimals). None of the current examples returns them.

### 2026-12-19: An equation's symbols depend on the variable by default when differentiating

- **Structs**: `Relation`, `System`, `Derivative`; `freeSymbols`, `symbolKey`
- **Task**: make `differentiate(eq("y", add("x", 2)), "x")` give `dy/dx = 1` instead of `0 = 1`, by treating every symbol in a relation besides the variable as dependent when no `dependent` option is given.
- **Affordances**:
  - Relations and systems are their own kinds, so "is this an equation?" is a check on `kind`, with no need to look inside.
  - `freeSymbols` on the tree after inlining the scope gives exactly the symbols left to depend on the variable: defined ones are already written out, and a lambda's parameters are bound, so they're left out without extra work.
- **Friction**:
  - Nothing in a relation says which symbols are quantities and which are parameters, so `a` in `y = ax` gets `da/dx` too. A caller has to name `dependent` to keep it constant. A symbol-level marker for parameters, or a context that declares them, would let compute tell them apart.

### 2026-12-19: Solving restrictions together into a domain

- **Structs**: `Relation`, `Interval`, `FiniteSet`, the `union` apply; `freeSymbols`, `substitute`
- **Task**: add compute's `domain`, the set where an expression has a value, from its `restrictions`.
- **Affordances**:
  - Restrictions are plain relations, so the same boundary-point solver `solveSet` uses for inequalities worked for them unchanged: solve each link as an equation, then test `holds` on every restriction between the points. No set intersection was needed.
  - Returning the set as intervals, finite sets and a `union` meant the result has the same shape as an inequality's solutions, and reuses `SetSolving`'s problems. `SetSolving` itself didn't fit: its `where` is the conditions on other symbols under which the solutions are right, and a domain never has any, so `domain` returns its own `DomainResult` with just `set` or `problem`.
- **Friction**:
  - `tan x`'s domain is ℝ ∖ {π/2 + kπ | k ∈ ℤ}, which structs can write with `setDifference`, but the boundary-point method only gives intervals and lone points, so it comes back as an `endless` problem. Giving it would mean building the difference when every restriction is a `≠`.
  - A scope's numbers aren't put in by `inline`, so `domain` substitutes them itself before solving. `substitute` takes a symbol node, not a scope key, so it walks `freeSymbols` to match keys to symbols.

### 2026-12-21: Writing intervals, matrices, vectors and logic as beads

- **Structs**: `Interval`, `Matrix`, `Vector`; the `and`, `or`, `not` and `sign` applies
- **Task**: add the writers strands was missing, so every kind of node can be shown as math.
- **Affordances**:
  - An interval keeps each end's openness and which way an open square bracket faces, so `]0,1[` is written as it was meant with no guessing.
  - `and` and `or` hold any number of operands, so `x=1∨x=2∨x=3` is one flat node to write.
- **Friction**:
  - `(0,1)` is written for an open interval but reads back as a tuple unless the grammar is told round pairs are intervals. `]0,1[` doesn't read back at all.
  - There's no bead for a vector, so one is written as a matrix with one row or column and reads back as that matrix. Its angle brackets, and a matrix's round ones, are lost, since the matrix bead doesn't say which brackets it's drawn in.
  - No parselet reads `∧`, `∨` or `¬`, so what's written for logic reads back as `unsupported`. The `words` notation is written with signs too: letters `and` would read as a·n·d.
  - Still unwritten: the dot notation for derivatives (written with primes) and scientific notation for approximate numbers (written as plain decimals). `mod` and `choose` aren't built-in operators, so whoever adds them to a context writes them.

### 2026-12-22: Making brackets an author can define

- **Structs**: `Tuple`, `Interval`, `FiniteSet`; `grouped`; `apply`
- **Task**: add strands' `definePairParselet`, and build the grouping, tuple, interval, set and floor readings of a pair of brackets with it.
- **Affordances**:
  - Every reading is a function from what's inside to a node, so one parselet maker covers them all.
- **Friction**:
  - A comma list reaches the author as a tuple whose style has `brackets: "none"`, so every pair that takes a list has to know that style, and forgetting it silently wraps the tuple instead. It's meaning held in style again.
  - `grouped` and a tuple's `brackets` allow only round, square and curly, so brackets such as `⟨a, b⟩` that only group can't be recorded.

### 2026-12-22: Adding sums in sigma notation

- **Structs**: a new kind, `Summation`; `Relation`, `Integral`, `Limit`; `binderOf`
- **Task**: read `∑_{n=1}^5 n²` from a sum bead, so that the index is bound and the input can match and color it.
- **Affordances**:
  - One case in `binderOf` was all that `freeSymbols`, `substitute`, `bindingAt` and the parse's `boundBy` needed, so the input's `caretMatches` and `parameters` plugins worked on sums with no change.
  - The start below the sign parses as an ordinary `Relation`, so the parselet only takes it apart.
  - Taking `bounds` from `Integral` kept the two alike.
- **Friction**:
  - An `add` was already called a sum all over the docs, so the kind is `summation`, though its bead is `sum`.
  - `i` and `e` are constants before a parselet sees them, so `∑_{i=1}^n i` is `unsupported` unless the context declares `i` as a variable (issue 255).
  - A node that reads on over the product after it, as a limit and a summation do, has to be bracketed as any factor but the last. A binding power can't say that, so strands' product writer asks for it by kind.
  - `bounds` only holds a range from one value to another, so `∑_{d|n}` and `∑_{x∈S}` have no struct.
  - `compute` doesn't evaluate a summation yet, and reports `notANumber` for one, which isn't quite true of a finite sum.

### 2026-12-22: A binder's variable is a symbol inside it

- **Structs**: `Summation`, `Integral`; `SymbolNode` and `Constant`
- **Task**: read `∑_{i=1}^n i²` and `∫ e de` with their variables as symbols (issue 255). This settles the friction with `i` in the entry above, "Adding sums in sigma notation".
- **Affordances**: a letter's meaning is settled while parsing, as a symbol or a constant, so structs needed no change and nothing that reads the tree has to ask which `i` is meant.
- **Friction**:
  - A symbol `i` and the constant `i` print the same, so `toDebugString` can't tell `∑ i + i` read rightly from read wrongly. The tests compare structs instead.
  - A sum's first value is outside its body, but it's read together with the index, so the index's own letter there (`∑_{i=i}`) is a free symbol, not the constant.

### 2026-12-22: Dragging the numbers in a fraction

- **Structs**: `Rational`, `RationalStyle`
- **Task**: let the input's `scrubbableDecimals` plugin drag the 1 and the 2 of ½, and the parts of 3½, each on its own. This follows "Finding written numbers for dragging and sliders" (2026-11-23).
- **Affordances**: a fraction's range is its bead, so the plugin could find the numbers in the bead's slots without the struct.
- **Friction**:
  - A fraction of integers is one `Rational`, so its numerator and denominator have no path, no range and nothing for `replaceNode` to replace. The plugin reads and writes the slots' beads itself.
  - The kind changes with the value: `1/2` is a `Rational` and `1/0` or `1/2.5` is a `divide`. A drag through 0 changes the tree's shape, so replacing a node and comparing trees can't check it.
  - `fraction(1, 0)` builds new integers for its division, which lost the beads of the parsed ones. The parselet now divides the parsed nodes itself.

### 2026-12-22: Turning mixed numbers off

- **Structs**: `Rational` with mixed style, `mixed`, `spellRational`
- **Task**: add `numbersGrammar({ mixedNumbers: false })`, which reads 3⅝ as a product, and still write a `mixed` node with that grammar.
- **Affordances**: a mixed number is a `Rational` whose style says how it's written, so writing it as 29/8 instead changes no meaning, and the input's screen reader can tell a mixed number from a product by the result's `kind` alone.
- **Friction**: `spellRational` spells only the notation in the style, so the writer works out the improper numerator itself.

### 2026-12-22: Graphing on a number line and in space

- **Structs**: `Relation`, `Tuple`, `Interval`, `FiniteSet`, `SetBuilder`, the constant `reals`
- **Task**: let the graphing calculator example show 1D and 3D as well as 2D.
- **Affordances**:
  - `solveSet` gives one set for a row, and an interval says whether each end is closed, so a number line's filled and open dots are read straight from the struct.
  - A tuple holds any number of elements, so points in space needed only a different count.
- **Friction**:
  - A solution set has several shapes (`interval`, `finiteSet`, `setBuilder`, a `union` of them, the constant `reals`), and `elementsBetween` lists only the points, so whoever draws one walks the union to pick out the intervals.
  - `solveSet` takes no scope, so `x > a` is `otherSymbols` until the app substitutes `a` itself.

### 2026-12-23: Sampling surfaces

- **Structs**: `Relation`, `Apply`, `Rational`
- **Task**: add `compileSurface`, which cuts a surface's triangles along the boundaries of its expression's restrictions.
- **Affordances**:
  - A restriction is a `Relation`, so its boundary is where one side minus the other is 0. That needs no solving, only a function that changes sign, which works for `sin(xy) + x + y ≥ 1` as well as for a circle.
  - `factor` gives a product of powers in plain `apply` nodes, so finding the parts of `x² − 2xy + y²` that change sign, `x − y`, was a short walk.
- **Friction**: a `Rational`'s numerator is a string, so testing one for 0 by truthiness is always wrong and nothing says so: `!node.numerator` typechecks. A shared test for a node that's 0 would help.

### 2026-12-24: Drawing double integrals as volumes

- **Structs**: `Integral`, `Condition`, `Relation`
- **Task**: let the graphing calculator draw `∫₀⁴ ∫₀ˣ (x + y) dy dx` as the solid it measures, and give `compileSurface` a `where`.
- **Affordances**:
  - Nested integrals are nested nodes, each with its own variable and bounds, so the region is read straight from them, and the inner integral on its own is already the outer one's integrand, for an area in 2D.
  - `substituteAll` puts both variables on their axes at once and renames what would be captured, so any two letters work, even `x` and `t`.
  - A region is a list of `Condition`s, which `compileHolds` tests and `relationsOf` finds the boundaries of, so `where` needed no new struct.
- **Friction**: `a ≤ x ≤ b` is false when `a > b`, but an integral's bounds can be in either order, so "between" has to be written as an `or` of two chains, which doubles the boundaries.

### 2026-12-24: Sampling solids

- **Structs**: `Relation`, `System`, `Condition`
- **Task**: add `compileSolid`, which encloses the solid where a condition in three variables holds, and draw inequalities with it in 3D.
- **Affordances**:
  - A chain is one `Relation` with a list of operators, so `0 ≤ z < 1` is two neighboring pairs of operands, and each gives a side with its own strictness. Nothing had to be split up or matched back together.
  - A relation, a system and `and` all come down to a list of relations that must hold, so one walk covers them, and a side's index is its relation's.
  - "How far from failing" is one side minus the other, whatever the operator, so `or` is the larger of two, `and` the smaller, and `not` a change of sign.
- **Friction**: an equation is a `Relation` like any other, so a chain can mix `=` with `<`, as in `z = x < 3`. That holds only on part of a surface and has no solid, and nothing in the struct sets it apart: each caller looks through `operators` for `eq`.

### 2026-12-24: Sampling regions

- **Structs**: `Relation`, `Condition`
- **Task**: add `compileRegion`, which solves for a region's boundaries when it can and samples otherwise, and draw the calculator's 2D inequalities with it.
- **Affordances**:
  - `relationsOf` gives every relation in a condition, and each neighboring pair of operands made an `eq` is one boundary, so chains, `or` and `not` need no code of their own when solving.
  - The functions that say how far a condition is from failing, written for solids, take any number of variables, so regions use them as they are.
- **Friction**: `solveFor` gives where its solutions hold as `Condition`s, and finding where they fail means picking out each `ne` by its `operators` and solving it as an `eq`.

### 2026-12-27: Dense surfaces and solids

- **Structs**: `Relation`, `Condition`, `Apply`
- **Task**: add `compileDenseSurface` and `compileDenseSolid`, which find the whole curves and sheets that graphs such as `x^x = yz` and `y < x^x` are made of where they're only dense.
- **Affordances**:
  - `denseBranches` gives the shared exponent as a node, so "where it's constant" is just `eq(exponent, c)`. `solveFor` turns that into a surface, and `substitute` puts it into the branch, which is then an ordinary `where` for `compileSurface`. A sheet of a solid needed no geometry of its own.
  - Conditions combine with `and` and `not`, so "the branch, where it's dense" and "all but where it's dense" are each one node for the samplers that exist already.
- **Friction**:
  - A branch's `node` is typed `Node`, though it's a relation whenever a relation was given, so it's cast to `Condition` to go in an `and`.
  - Solving for where the exponent is some number needs a symbol nothing else uses, and there's no way to make one, so it has a name nobody would type.

### 2026-12-28: Surfaces that are only a point

- **Structs**: `Relation`, `Apply`
- **Task**: have `compileSurface` find the single point of `√(−x² − y²)`, where rounding can put the radicand just under 0.
- **Affordances**: a restriction's operand is the very subtree it restricts, so putting its bound in place of that subtree (`√0`) gives the value there with no rounding, for `√`, `arcsin` and any other function alike, with no case for each.
- **Friction**: each caller that needs a chain's neighboring pairs, with the operator between them, zips `operands` and `operators` by index again. A shared list of a relation's links would help.

### 2026-12-28: Images of graphs

- **Structs**: `Relation`, `Condition`, `Call`
- **Task**: add `graphImage`, which draws rows of math and describes them in words.
- **Affordances**:
  - A drawing and its description both come from the same samples, and neither has to look inside a struct: what a row is was settled by then.
  - A struct can be a row as it is, with no text in between, and `writeStrand` gets back what's needed to read its equation aloud.
- **Friction**: a function's own name, `f` in `f(x) = x²`, is the first operand's `function`, if the relation's first operand is a call of a symbol. Labels need it, and rows find it too, each with its own check.

### 2026-12-28: Solving for one power

- **Structs**: `Apply<"root">`, `Relation`
- **Task**: have `solveFor` solve equations with one power of the variable, as `(xy)³ = 1`, by taking a root.
- **Affordances**: a square root is a `root` with the index 2, so square roots and every other root are one case, and an odd `root` of a negative is real, so `∛(1 − x³)` needs no conditions.
- **Friction**: none in the structs. Compute expands `(xy)³` before solving, so `1/x` is found again by taking exact roots of the top and bottom of `1/x³`.

### 2026-12-28: Graphing equations that can't be solved

- **Structs**: `Relation`, `Condition`, `Apply<"multiply">`
- **Task**: have `compileRegion` trace an equation's curve, and `graph` choose between solving, factoring and tracing.
- **Affordances**:
  - An equation is a `Relation` like an inequality, so everything between a row and the screen that carries an inequality's region carries an equation's curve with no new type.
  - `solveFor`'s `where` says exactly what was divided by, so asking whether solutions were lost is solving each `≠` as an equation and putting its solutions back.
- **Friction**: a `where` of `x ≠ 0` can mean that the equation has no solutions there (`xy = 1`), or that the solutions given aren't all of them (`xy = x`). The two look the same, and each caller has to put x = 0 back in to tell.

### 2026-12-28: Graphing surfaces that can't be solved for

- **Structs**: `Relation`, `Apply<"multiply">`
- **Task**: have `compileSolid` trace an equation's surface, and `graph` choose between solving, factoring and tracing in 3D.
- **Affordances**: the equation goes where an inequality did, as in 2D, and factors that can't be solved multiply back together into one equation to trace.
- **Friction**: making a `≠` from `solveFor`'s `where` into its equation means copying the relation with other operators.

### 2026-12-28: Graphing what has no area or volume

- **Structs**: `Relation`, `Condition`, `SetBuilder`
- **Task**: have the number line, the plane and space draw the same conditions, among them `≠`, chains with equations, and `≤` that only holds where it's equal.
- **Affordances**:
  - A condition that can't be solved is still a set, as a set-builder over the reals, so the number line takes solved and unsolved rows alike.
  - Splitting a chain, a system and an `and` all give the same thing, a list of relations with one operator each, and the rest of the work only needs that.
- **Friction**:
  - There's no builder for a relation from an operator in a variable, only one for each operator, so one link of a chain is made as `{ ...eq(a, b), operators: [operator] }`.
  - The shared list of a relation's links that earlier entries wish for is now written once more, in compute's `links.ts`, and again in graph.

### 2026-12-28: Products over an index, and evaluating them and sums

- **Structs**: `Summation`, `Product`
- **Task**: add `Product`, and have compute evaluate finite sums and products and see their terms in domains, limits, derivatives and integrals.
- **Affordances**:
  - `Product` has exactly the parts of `Summation`, so nearly every place that handles one handles both with a second `case` label, and parsing, writing and evaluating share their code.
  - `substitute` and `freeSymbols` already know the index is bound, so writing a sum out as its terms is one `substitute` for each, and everything that reads an `add` works on the result.
- **Friction**:
  - `substitute` can leave a shape no builder makes: a number put in for `n` in `x − n` gives a `negate` of a rational, and each caller has to run `canonicalShape` over the result.
  - `substitute` renames an index that would be captured, but code that writes definitions into a body with its own walk, as compute's `inline` does, has to do that renaming again, since `fresh` is private to it.

### 2026-12-28: Geometric sums to infinity, and derivatives of sums

- **Structs**: `Summation`, `Apply<"power">`, `Call`
- **Task**: have compute find the ratio of a geometric sum from how its term is written, and differentiate a sum term by term.
- **Affordances**:
  - The ratio of a term is the product of its factors' ratios, so reading it is one `case` for each operator, and subtraction and `√` need none of their own.
  - The derivative of a sum is the same node with another `body`, and the first term is one `substitute`.
- **Friction**:
  - ∞ is a constant like π, so whether a bound is infinite is a check on its name wherever a sum is read.
  - The friction in the entry before this one is gone: `substitute` now gives the shape builders do, and compute's `canonicalShape` over its result with it. Its `inline` still renames captured indexes itself.

### 2026-12-28: Piecewise functions

- **Structs**: `Piecewise`, `Condition`
- **Task**: add `Piecewise`, read it from LaTeX, plain text and the input, and have compute evaluate it.
- **Affordances**:
  - A case's condition is the `Condition` that already existed, so testing which case holds is `holds`, and chains, systems and `or` work in a case with no more code.
  - An optional `otherwise` beside the cases, not a last case with a special condition, means code that reads conditions never meets one that isn't a relation or logic.
- **Friction**:
  - `children` gives values and conditions alike, so a walk that expects numbers, as compute's `evaluationProblems` does, has to know a piecewise's shape to keep from reporting its conditions as not being numbers.
  - A piecewise can break at the edge of any condition, and code that finds breaks from operators alone misses them without failing: an integral over a narrow case came out as 0. Each such place has to be told to stop at the new kind.

### 2026-12-28: Derivatives, limits, integrals, domains and curves of piecewise functions

- **Structs**: `Piecewise`, `Relation`
- **Task**: have compute find where the cases of a piecewise function change, and work on each stretch between.
- **Affordances**:
  - Between two breaks, putting a case's value in place of the node leaves an ordinary expression, so limits, integrals and domains reuse what they had with no knowledge of cases.
  - The derivative of a piecewise function is another one, and a point where there's no derivative is just a point where no case holds.
- **Friction**:
  - A case holds only where the ones before it don't, but its condition doesn't say so. Dropping `otherwise` at one point means giving it a condition such as `x ≠ 0`, which reads oddly beside `x > 0`.
  - The equations for a condition's edges have to be collected from its relations, the domains of their sides and their signs, and nothing warns when one is missed.

### 2026-12-28: Graphing piecewise functions

- **Structs**: `Piecewise`, `Relation`
- **Task**: have compute sample curves, regions, surfaces and number lines that break where a case changes.
- **Affordances**:
  - Conditions are relations, so the equations of their edges can be passed to code that already breaks a graph where an expression is 0. A surface needed no more than that, even with conditions such as `x² + y² < 4`.
- **Friction**:
  - Every sampler looks for its own breaks, and one that hadn't been told about cases still gave a graph that looked nearly right: a steep wall in place of a jump, or a closed end that should have been open.

### 2026-12-30: Powers of negatives by the exponent's exact value

- **Structs**: `Rational`, `Apply` (`power`, `divide`), `SymbolNode`, `Lambda`, `Summation`
- **Task**: have everything in compute agree that `(−8)^(1 ÷ 3)` is −2, as `evaluateExact` did. This replaces the rule in "Restrictions and special points for graphing", which went by whether the exponent was a `Rational`.
- **Affordances**:
  - A `Rational` holds an exact fraction, and every other exponent can be worked out to one, so `1 ÷ 3`, `2 ÷ 6`, `⅓ + 0` and `1/n` with n = 3 all reach the same rule without being rewritten first.
  - `freeSymbols` tells which exponents depend on a variable, so all the others can be worked out once, when a function is compiled.
- **Friction**:
  - `1 ÷ 3` and `⅓` are different nodes with the same value, and code that read the node's kind looked right until the two were compared. Nothing in the types says that a question about a value shouldn't be answered from the kind.
  - A number in floating point can't say whether it's ⅓, so a function's argument and a sum's index have to carry their exact values through compiling. An argument that depends on a sum's index still doesn't.
- **Alternatives**: `divide(1, 3)` could build a `Rational`, but then `1 ÷ 3` and `⅓` couldn't be told apart by `check`, and `1/n` would still need this.
