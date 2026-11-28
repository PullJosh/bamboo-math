# API notes from the doc comment pass (2026-11-28)

Every reference-facing doc comment in every package was rewritten for the generated `/reference` pages. Doing that meant reading every export closely, and these are the notes it produced: places where the public API could be simpler or easier to understand while reaching the same goals. The summary comes first, then the detailed notes from each area.

Nothing here has been changed. Every item is a proposal.

## Bugs and stale behaviour found along the way

- **compute: `solveFor(x² + 1 = 0)` gives `x = ±√(−1)`** with an empty `where`, and `solveSet` gives `{√(−1), −√(−1)}`. The false condition `−1 ≥ 0` seems to be dropped as if it held. The new doc comments for `solveFor` and `solveSet` describe this behaviour, so they need updating when it's fixed.
- **compute: `holds` treats a system differently from an `and`** of the same relations. `holds(and(x > 0, y > 0), { x: −1 })` is `false`, but the same thing as a `system` is `undefined`. `compileHolds` does the same.
- **compute: `factor(8 − x³)` isn't factored**, while `factor(9 − x²)` is. The cubes methods need the higher-degree term to be positive.
- **input/dom: setting `input.structsContext` may not redraw.** The setter stores the context, but nothing redraws, so semantic styles stay stale until the next edit. The `grammar` setter does redraw. Not checked in a browser.
- **input: dead code.** `plugins/greek/index.ts` holds a second, unused copy of `symbolShorthands`.
- **Old comments that were wrong** (corrected in the new ones): `writeStrand` writes absolute values with bars, not `abs(x)`. A slot range can cover every slot of a bead. The `names` plugin doesn't parse ∞, the grammar does. A missing operand's issue range is the operator bead.

## Themes that cut across packages

### 1. Too much is public

The biggest single improvement would be a smaller public surface. Many exports exist only because a built-in needed them, or because a type had to be nameable:

- **parse:** 14 of its 39 exports are composition machinery (`presetParts`, `flattenParts`, `inPriorityOrder`, `nameFactory`, `PartsOf`, …) and `didYouMean`. None of them parse anything.
- **input:** about 40 key handler exports, plus a group array per file, exist so an author can drop one handler. Of the ~17 plugin exports, 8 are type plumbing (`AnyPlugin`, `UntypedOverrides`, `BeadsIn`, …). Pure edit helpers duplicate the `Transaction` actions.
- **strands:** about 25 built-in parselets are exported one by one, as are 9 binding-power constants and 8 position helpers.
- **structs:** `RuleSite`, `rationalFromBigInts`, `isKind` and `divide.fraction` add little.
- **Both fixtures entry points** (`@math-libraries/input/fixtures`, `@math-libraries/strands/fixtures`) put test data in the public reference.

A few patterns would let most of these go:

- A key handler `omit` list on plugins, e.g. `defaults({ editing: { omit: ["selectAll"] } })`.
- One `bindingPowers` object in place of the nine constants.
- A `/compose` subpath for parse's composition machinery.
- Keeping fixtures out of `exports`, or marking them internal for the generator.

### 2. Common tasks take too many steps

- **LaTeX to structs** takes four calls across three packages: `tokenizeLatex` → `parse(…, defineLatexParselets(), undefined)` → `resolveGrammar` → `parseStructs(strand!, grammar.parselets, {})`. A single `parseLatex(text)` would cover most uses.
- **`parseStructs`** could take the grammar itself, with an optional context: `parseStructs(strand, grammar)`.
- **Text to strand:** there's no public way to do it, so every strands example imports `chars` from the test fixtures. A `strandFromText("2x+1")` is needed.
- **`resolvePlugins`** returns a config with no grammar, so every caller spreads one in. A `createConfig({ plugins, grammar, overrides })` would make that one call.
- **Reconfiguring an input** goes through `input.plugins`, `input.overrides` and `setPlugins`, and setting `plugins` alone can throw. A single atomic `input.configure({ … })` would replace all three.
- **Holding a transaction** for a slider needs `if (!held?.active) held = input.hold()` before every update. The handle could restart itself.

### 3. One idea, several shapes

The same concept is represented in more than one way:

- **Failure results:**
  - compute has four: a `problem` object, a `problem` string, `undefined`, and a `problem?: undefined` union.
  - parse's `ParseResult` is a fifth.
  - A shared `{ ok: true, value } | { ok: false, problem }` would let one guide page explain them all.
- **Modifier keys:** booleans in `KeyPress`, required booleans in `PointerModifiers`, and an array in `ShortcutKeys`.
- **Pointing at a bead or slot:** five ways (slot paths, `(path, index)`, `GridLocation`, `{ path, start, end }`, `BeadAnchor`).
- **Variable arguments in compute:** some take `SymbolNode | string` and others only `string`. Some default to `"x"` and others require it.
- **Point fields in compute:** `t`/`v` in `CurvePoint` and `KeyPoint`, but `at`/`value` in `SpecialPoint` and `SetElement`.
- **Options placement:** `row(options?, ...children)` takes options first, while `rowArray(name, template, options?)` takes them last. compute's graph helpers mix five positional arguments with options objects.
- **Builder style variants** come in three patterns: methods (`multiply.implicit`), a style argument (`vector(…, style)`), and `withStyle`.
- **Scenarios:** `Scenario` and `EditingScenario` are two shapes for the same idea.

### 4. Overloads that do two jobs

- `differentiate(node, variable)` takes a derivative, while `differentiate(node, options)` carries out the derivatives written in `node`. A separate `carryOut(node)` would match the glossary.
- `findLimit` has the same two jobs. `findLimit` plus `evaluateLimit(limitNode)` would separate them.
- `solveFor` / `solveForWhere` / `solveSet` / `solveSetWhere` form a 2×2 grid. If `where` were always present on the result, only `solveFor` and `solveSet` would be needed.

### 5. Things a comment had to explain that a type or name could carry

- `Input.showHelp` is a setting that reads like a method. Renaming it `helpScreen` would leave `showHelp()` free to open help.
- `withStyle` drops brackets along with the rest of the style. It should merge, or be called `replaceStyle`.
- The layout and mark option types mix real options with arbitrary attributes through an index signature, so a typo silently becomes an attribute. Move attributes to an `attributes` key.
- The `plugins`, `overrides` and `grammar` component props must keep the same identity across renders, but only `plugins` warns when they don't.
- `requires: ["typing"]` really means "needs the char bead".
- `typeCharacter` must be reused with `fallback: true`, or it swallows every key.
- `fraction(2, 4)` is typed `Rational | Apply<"divide">`, so literal fractions need narrowing before use.
- Two different `Binding` types exist in structs, and the set-builder one is silently not exported.
- Public functions take types that aren't exported: `NavigationConfig`, `BeadReader`, `Side`, compute's `Limit`. Their reference pages show names that can't be clicked.
- The component packages don't re-export `Input`, so `{@link Input}` can't resolve there. Svelte also has no `MathInputProps`.

### 6. Naming collisions across packages

- `fraction`, `matrix`, `system`, `limit` and `tuple` are both strands bead types and structs builders, so an app importing from both packages has to rename on import.
- `KnownFunction` appears twice in the reference.
- `Limit` means a node in structs and `number | undefined` in compute.
- `symbolKey` and `keyOf` are both "keys" but mean different things.

## Detailed notes by area

The sections below are the notes as written for each area during the pass.

### API notes: @math-libraries/structs

Written while rewriting every public doc comment in `packages/structs/src`.

#### Naming and exports

1. **Two `Binding` types, one hidden.** `node.ts` exports `Binding` (a set-builder's `{ variable, domain }`) and `traverse.ts` exports a different `Binding` (`{ binder, index }`, what `bindingAt` returns). `index.ts` does `export type * from "./node.js"` and then `export { type Binding } from "./traverse.js"`, so the explicit one wins and the set-builder type silently isn't public, even though `SetBuilder.bindings` uses it. Rename both: `SetBuilderBinding` (or `BoundVariable`) for the node part, and `BindingSite` / `Binder` for what `bindingAt` returns.

2. **`RuleSite` is exported but unusable.** `validate` has no way to add rules, and the `Rule` type that takes a `RuleSite` is internal. Make it internal, or open up custom rules on purpose (`validate(root, context, { rules })`).

3. **`rationalFromBigInts`, `rationalParts`, `oppositeOf`, `isNegative` overlap with the builders.** `rationalFromBigInts(n, d, style)` is `rational(n, d)` for bigints plus an unchecked style, and it throws on zero where `rational` doesn't. Consider: `rational` already accepts bigints, so drop `rationalFromBigInts` from the public API, and give `withStyle` the job of adding a style. `oppositeOf` is `negate` restricted to rationals; the name could be `negateRational` so the two are found together.

4. **`constant(name)` vs `constants[name]`.** Two ways to get the same thing. `constants` is shorter and reads better; `constant` only earns its place for the inverse-trig style. Could be `withStyle(constants.arcsin, { notation: "inverse" })` and drop `constant`.

5. **`NodeKind` / `NodeOf` / `isKind`.** `isKind(node, "symbol")` is barely shorter than `node.kind === "symbol"`, and since TS 5.5 an arrow `(n) => n.kind === "symbol"` narrows in `filter` too. Candidate for removal.

6. **`ConstantName` re-export.** `node.ts` re-exports `ConstantName` from `known-constants.ts`, and `index.ts` reaches it through `export type * from "./node.js"`. Harmless, but `KnownFunction` appears twice in the reference (once from structs, once re-exported via strands). Export each name from one module.

#### Builders

7. **Builders with object-attached variants are inconsistent.** `multiply.implicit/times/dot`, `divide.slash/obelus/fraction`, `power.onFunction`, `sqrt.showIndex`, `abs.function`, `call.bare`, `tuple.bare` attach style variants as methods; `derivative`, `vector`, `matrix`, `interval`, `setBuilder`, `constant` take a style (or need `withStyle`); `vector` and `matrix` take a style argument directly. A reader has to learn three patterns. Pick one. My preference: every builder takes an optional trailing `style` object, typed per operator, and the method variants go away:

   ```ts
   multiply([2, "x"], { sign: "implicit" });
   divide(6, 3, { notation: "obelus" });
   call(constants.sin, ["x"], { parentheses: false });
   ```

   Variadic builders (`add`, `multiply`, `and`, `or`, `union`, `finiteSet`, `tuple`, `call`) can't take a trailing style without becoming ambiguous, which is probably why the methods exist. Taking an array (`add([a, b, c], style?)`) fixes that at the cost of brackets. Worth deciding once across the package.

8. **`divide.fraction` is a synonym for `divide`.** Exists for symmetry only. Remove.

9. **`fraction`, `rational` and `mixed` return unions.** `fraction(2, 4)` is typed `Rational | Apply<"divide">` because a zero denominator gives a division (ADR 0003). That's honest, but it means every caller with literal non-zero denominators has to narrow before calling anything that takes a `Rational` (I hit this writing the `spellRational` example: `spellRational(fraction(-2, 4))` doesn't typecheck). Options: an overload that returns `Rational` when the denominator is a non-zero literal type isn't expressible for numbers; alternatively split into `fraction` (throws or returns Rational for non-zero) and keep the total behaviour in the parser only. At minimum, document the narrowing pattern.

10. **`negate` has a surprising overload set.** `negate(a: string | SymbolNode | Apply): Apply<"negate">` and `negate(a: NodeLike): Apply<"negate"> | Rational`. Passing a `Node` you know isn't a rational still gives the union. Fine, but the folding rule (`negate(2)` is a rational, `negate(-2)` isn't) is the kind of thing that surprises people; it's worth a short guide page on canonical shapes, linked from `add`, `subtract`, `negate`.

11. **`subtract` and `plusMinus(a, b)` build sums, but `multiply` doesn't flatten.** `add` flattens ungrouped sums; `multiply(2, multiply(3, 4))` keeps nesting. That asymmetry isn't stated anywhere a user would look (I added it to the `multiply` comment). Either flatten products the same way or say why not in the canonical-shape docs.

12. **`interval("[", 0, 1, ")")` uses bracket strings.** Readable at the call site, but the node stores `lowerClosed` / `upperClosed` booleans. Fine as is; just note that the builder's vocabulary and the node's differ.

13. **`mixed` with a negative whole part** negates the whole number. Correct, but a negative numerator (`mixed(1, -1, 2)`) is silently accepted and gives a strange value. `validate` doesn't catch it because the result is just a rational. Consider rejecting it like a malformed literal.

14. **`call("sin", "x")` calls a symbol named sin.** Easy mistake; `constants.sin` is required. Could `call` accept a `KnownFunction` name string and turn it into the constant? That would conflict with a user function named `sin`, so maybe not, but it's worth a lint in `validate` (a call of a symbol whose name is a known function).

15. **`withStyle` replaces the whole style, brackets included.** `withStyle(grouped(x), {...})` silently drops the brackets. Merge instead, or rename to `replaceStyle` so the behaviour is visible.

#### Traversal and keys

16. **`keyOf` vs `equals` vs `identical`.** Clear once read. `identical` is the only one that looks at style; consider `equals(a, b, { style: true })` instead of a second function, or keep both but cross-link (done in comments).

17. **`children` returns mutable `[Node, PathStep[]][]` tuples.** The arrays aren't readonly, while everything else in the package is. Return `readonly (readonly [Node, readonly PathStep[]])[]`.

18. **`mapNodes` doesn't restore canonical shape.** Rebuilding an `add` with `mapNodes` can produce a nested ungrouped sum, which `validate` then flags. Since `canonicalShape` exists only for this, `mapNodes` could call it on every rebuilt node, and `canonicalShape` could become internal.

19. **`replaceAt` with a bad path** writes into whatever is there (or creates properties on a fresh object) rather than failing. It should either throw or return `root` unchanged.

20. **`symbolKey` and `keyOf` are both "keys"** but mean different things (a display-ish name vs a structural key). `symbolKey` could be `symbolName` or `scopeName`.

#### Validation and printing

21. **`Problem.message` is English text with internal wording** ("The negation of 2/1 is a negative number, not a negation"). Fine for developers; just shouldn't be shown to users. Comment says so.

22. **`toDebugString` ignores some style** (`sqrt` prints `root(x, 2)`, `abs` prints `abs(x)` even with bars). The old comment said it follows each node's style; it follows most of it. Either make it complete or say "roughly".

#### Structs experience

- **Writing docs for every field made the style design look good.** Each style interface documents itself well: "left out, it's written as X; this field says Y". Having the default never named by a field (ADR 0002) means every comment has the same shape, which helps readers.
- **The `kind` field on every node is noise in the reference.** Eighteen near-identical "Identifies the node as …" comments. A generator could document discriminants automatically.
- **The `Binding` name clash (note 1) was only visible because of the reference pass**: the set-builder's binding type isn't exported, so its page can't be linked from `SetBuilder`.
- **The `Rational | Apply<"divide">` return of `fraction` (note 9) is friction** whenever code wants a rational from literals. ADR 0003's totality is right for parsed input; for code-authored literals it costs a cast.
- **Builder variants as methods (note 7)** are discoverable in an editor but awkward to document: TypeDoc shows them as properties of a constant, not as functions with their own signatures, so the reference reads worse than for plain functions.

### compute: API notes from the doc comment pass

#### `factor` doesn't gather repeated factors into powers

`factor(x³ − x² − x + 1)` gives `(x − 1)(x − 1)(x + 1)`. Textbooks (and students) write `(x − 1)²(x + 1)`. `factorCompletely` already tracks exponents per factor; merging factors with equal keys before building the product would fix it. Worth deciding before `check` grows a "factored form" rule, since that rule will compare against this output.

#### Cubes depend on the order of signs

`factor(8 − x³)` returns `8 − x³` unchanged, while `factor(9 − x²)` gives `(3 − x)(3 + x)`. `factorDifferenceOfCubes` requires the higher-degree term to be the positive one. The documentation has to explain sign/order preconditions per method; making each two-term pattern sign-symmetric (as difference of squares already is) would let the docs say "factors a sum or difference of cubes" and stop there.

#### Factoring methods take different parameter lists

`factorGcf` and `factorByGrouping` take `(polynomial, settings?)`, the others take `(polynomial)`. All are typed as `FactoringMethod`, which always passes settings, so this works, but the reference shows two signatures for what users see as one family. Consider giving all of them the `(polynomial, settings)` signature, or folding `FactoringSettings` into a `defineFactorGcf({ negative, rational })` factory per the repo's "default + define" standard, which would also let `FactorOptions` drop `negativeGcf`/`rationalGcf` (they only matter to two methods).

#### `solveFor(x² + 1 = 0)` returns `±√(−1)` (likely bug)

Both `solveFor` and `solveForWhere` return `x = ±√(−1)` with `where: []`, and `solveSet` returns `{√(−1), −√(−1)}`. The constant condition `−1 ≥ 0` is false, and is apparently dropped as if it were true. Either return a problem (`{ kind: "noRealSolution" }`) or keep the false condition. The doc comment currently states this behaviour so readers aren't surprised; it should change with the fix.

#### Three ways to solve

`solveFor`, `solveForWhere`, `solveSet`, `solveSetWhere` (plus `elementsBetween`) are four entry points with two result shapes (`Solving` lists, `SetSolving` sets) and two `*Where` twins. Readers have to learn a 2×2 grid. A single `solve(equation, variable, { as: "list" | "set", conditions: true })` would be one page, but the separate return types are valuable. A lighter step: drop the plain forms' separate pages by making `where` always present on the results (it's cheap to compute and empty for most inputs), so there are just `solveFor` and `solveSet`. The same applies to `cancel`/`cancelWhere`.

#### `Solving` is a discriminated union keyed on `problem`

Callers write `if (!result.problem)`; the success branch has `problem?: undefined`. A `kind: "solved" | "problem"` discriminant, or returning `SolveProblem` separately, would read more clearly in the reference, where the union renders as two anonymous object types.

#### A system and an `and` answer differently in `holds`

`holds(and(x > 0, y > 0), { x: −1 })` is `false` (one false part settles it), but `holds(system(x > 0, y > 0), { x: −1 })` is `undefined`, because a system gives up at the first part it can't test. Same in `compileHolds`. A system means "all of these", so it should combine like `and`. Then the docs could say "a system holds as `and` of its relations" and stop.

#### Argument order of the compile functions

`compileFloat(node, scope?, variable = "x")`, `compileHolds(node, scope, variables)` (scope required), `compileCurve`/`compileKeyPoints`/`compileDenseShare` take options objects. Putting `scope` before the variable means the common call is `compileFloat(node, {}, ["x", "y"])`. An options bag (`compileFloat(node, { variables: ["x", "y"], scope })`) or variables-first order would read better and match the curve functions. Also, defaulting the variable to `"x"` silently is surprising for `compileFloat(y²)`, which compiles to a function that ignores its argument and returns NaN.

#### `differentiate` does two unrelated things

`differentiate(node, variable, options)` takes a derivative; `differentiate(node, options)` carries out the derivatives already written in `node`. The domain glossary already has a separate word for the second ("carry out"), and the overloads are told apart at runtime by sniffing whether the second argument is a string or a node. A separate `carryOut(node, { scope })` export would make each page say one thing. `findLimit(node, variable, point, options)` / `findLimit(limitNode, options)` has the same shape and could become `findLimit` plus `evaluateLimit(limitNode)`.

#### Variable parameters accept `SymbolNode | string` in some places, `string` in others

`solveFor`, `solveSet`, `collect`, `conditionOf`, `differentiate`, `findLimit` take `SymbolNode | string`. `compileFloat`, `compileHolds`, `restrictions`, `specialPoints`, `compileCurve`, `compileKeyPoints`, `denseBranches` take a `string` (a symbol key, so `"x_1"` for `x₁`). A reader can't predict which. Accept `SymbolNode | string` everywhere, documenting the string as a symbol key.

#### `restrictions` and `compileFloat` default the variable to `"x"`; the curve functions require it

`restrictions(node)`, `compileFloat(node)` and `denseBranches(node)` silently assume `x`; `specialPoints`, `compileCurve`, `compileKeyPoints`, `compileHolds` require it. Pick one convention. Requiring it is safer: `restrictions(1/y)` currently returns `[]`, which reads as "no restrictions".

#### `specialPoints` / `compileCurve` / `compileKeyPoints` take five positional arguments

`specialPoints(node, scope, variable, from, to)` is hard to read at the call site (`specialPoints(f, {}, "x", -5, 5)`). An options object (`{ variable, scope, from, to }`) or the same compile-then-call shape as `compileCurve` would make the three graph helpers consistent.

#### `SpecialPoint.left`/`right` use the non-exported type `Limit`

`Limit` (`number | undefined`) is declared in curve.ts but not exported, so the reference shows an unlinked name. Also confusing because structs exports a different `Limit` (the limit node). Inline the type as `number | undefined` or rename it (`SideLimit`) and export it.

#### `CurvePoint` uses `t` and `v`

`t`/`v` are fine for graph code but read as time/velocity to most people. `KeyPoint` uses the same names. `x`/`y` would be wrong for parametric use, but `at`/`value` (as `SpecialPoint` and `SetElement` already use `at`) would make the four point types consistent: `SpecialPoint { at, value }`, `SetElement { at, exact }`, `KeyPoint { t, v, exactT, exactV }`, `CurvePoint { t, v }`.

#### Results with `problem` come in four shapes

`Solving`, `SetSolving`, `LimitResult` and `DenseBranches` each signal failure differently: `problem` object with `kind` (solve, limit), a `problem` string (`DenseBranches`), or `undefined` for "nothing to do" (`denseBranches`, `evaluateExact`). A shared `Result<T, P>` shape (`{ ok: true, value } | { ok: false, problem }`) would let one page explain all of them.

#### `share` is a constant

`DenseBranch.share` is always ⅓. A field that can only hold one value documents a proof, not data. Drop it and give `compileDenseShare` the constant, or keep it if other branch kinds with other shares are planned.

#### `relationsOf` is an odd one out

It's a small structs-tree helper (walks `and`/`or`/`not`/systems) living in compute. It needs no computation; it would sit more naturally in structs next to `isCondition`.

#### `Scope` keys are symbol keys, but nothing in the type says so

`Scope = Record<string, number | Node>`. Readers have to learn that `x₁` is `"x_1"`. A helper such as `scopeOf([[symbol("x", 1), 2]])`, or accepting a `Map<SymbolNode, …>`, would avoid the key format leaking out.

#### Structs experience

- Writing examples for every compute function was easy thanks to `NodeLike`: `add(multiply(2, "x"), 3)` is short enough for a doc comment. Without number/string coercion every example would need `integer()` and `symbol()` calls.
- `toDebugString` was handy for checking results, but its output (`root(2, 2)`, `x^2`, `-(π / 2)`) differs from how results are written in docs and comments (`√2`, `x²`, `−π/2`). There's no public pretty-printer to show what a struct "means" in plain math, so every example's `// →` comment is hand-written and can drift. A `toMathString` (Unicode, the spelling `evaluateExact` uses) would let docs and tests show results consistently.
- `derivative(body, ...variables)` and `limit(...)` builders exist, but `findLimit` and `differentiate` overload on their node kinds; the struct and the compute function overlap in a way that made the reference awkward to write (see the differentiate note).
- Sums being a single `add` node with negations as subtracted terms (structs ADR 0001) made `combineLikeTerms`, `collect` and `expand` easy to describe: "each sum" is unambiguous.

### API notes: parse, parse-latex, input-react, input-svelte

#### parse

##### Composition helpers don't belong in the parser's public API

`Composable`, `ComposableFactory`, `AnyComposableFactory`, `PresetOptions`, `WithFallback`, `nameFactory`, `presetParts`, `replace`, `rename`, `flattenParts`, `inPriorityOrder`, `PartsOf`, `FlattenedParts` and `didYouMean` make up 14 of parse's 39 exports, and none of them parse anything. They're the shared machinery behind input plugins and grammar pieces. Someone reading the parse reference to learn how to write a parselet has to skip past them.

Proposal: move them to a subpath (`@math-libraries/parse/compose`) or a small internal package. Keep `replace` and `rename` re-exported from `input` and `strands`, where app authors meet them. `flattenParts`, `inPriorityOrder`, `presetParts`, `nameFactory`, `PartsOf` and `FlattenedParts` are for people building a composition system, which today is only this repo.

##### `presetParts` is untyped

`presetParts(factories, options: object, defaults: object)` takes plain `object` for both options arguments, even though `PresetOptions<Factories>` describes exactly their shape.

```ts
// now
presetParts(factories, options, { fractions: false });
// proposed: typo in a part name is a type error
presetParts<typeof factories>(factories, options, { fractions: false });
```

##### `ParseResult` could be a discriminated union

The doc comment has to explain that either `result` is set and `issues`/`fragments` are empty, or the reverse. `fragments` can also be derived from `sourceMap` (each fragment is a top-level entry without its `parts`).

```ts
type ParseResult<R> =
  | { ok: true; result: R; sourceMap: readonly SourceMapEntry<R>[] }
  | {
      ok: false;
      issues: readonly Issue[];
      sourceMap: readonly SourceMapEntry<R>[];
    };
```

##### Five define functions that only add `kind`

`defineLeafParselet`, `definePrefixParselet`, `defineInfixParselet`, `definePostfixParselet` and `defineJuxtapositionParselet` each just add `kind`. One `defineParselet({ kind: "infix", … })` taking the union would infer as well and is one export instead of five. Separately, every example has to spell out `<Item, Result, Context>` on each call (`defineLeafParselet<string, number, null>(…)`), which gets noisy for a set of parselets. A builder that fixes the types once would help:

```ts
const p = parselets<string, number, null>();
const digit = p.leaf({ parse: (reader) => … });
const minus = p.infix({ bindingPower: 10, associativity: "left", parse: … });
```

##### `JuxtapositionParselet` has an unused `Item` parameter

It exists only so the `Parselet` union can share type parameters, and it needs an eslint-disable. If parselets were defined through a single generic union (above), the per-kind interfaces could drop it.

##### `SourceRange.path` is `unknown[]`, compared by JSON

Steps are opaque, but the parser compares them with `Object.is` or `JSON.stringify` when it deduplicates issues. The comment has to tell users to use plain data. A `Step` type parameter, or typing steps as JSON values, would let the type say so.

##### `Reader.decline` doesn't always decline

`reader.decline(kind)` proposes an issue. The issue is dropped if the parselet goes on to succeed or a deeper parselet has one, and it's reported only if the parse gets stuck there. The name suggests a final action. `reader.fail(kind)` or `reader.issue(kind)` would be no better, so the current name may be fine, but the conditional behaviour took a paragraph to explain.

#### parse-latex

##### The common case takes four steps and three packages

Turning LaTeX into structs means `tokenizeLatex` → `parse(tokens, defineLatexParselets(), undefined)` → `resolveGrammar([defaultGrammar()])` → `parseStructs(strand!, parselets, {})`. The `undefined` context and the `!` are noise. A `parseLatex(text, options?)` that returns `ParseResult<Strand>` with ranges already turned into text offsets would cover most uses. Text offsets would come from `textRangeOf`, which then needn't be public.

##### `textRangeOf` ignores `path` and returns an anonymous type

It's correct because LaTeX parselets never nest sources, but the signature accepts any `SourceRange`. If it stays public, give the return type a name (`TextRange`) and accept only what LaTeX parsing produces.

##### `LatexParselet` context is `unknown`

Callers must pass something as the context (`undefined` in the example). If `parse` made `context` optional when `Context` is `unknown` or `undefined`, this would read better everywhere, not only here.

#### input-react and input-svelte

##### Three props must be stable by identity

`plugins`, `overrides` and `grammar` are compared by identity, and a new value reconfigures the input. Every one of their comments has to warn about this, and React only warns at runtime for `plugins`. Either compare plugin lists structurally (names plus options), or apply the same dev warning to `grammar` and `overrides`.

##### Help is spread over two props

`showHelp` and `helpHint` both configure the help screen, and turning help off is done by removing a key handler from a plugin. One `help` prop would be easier to find:

```tsx
<MathInput help={{ show: defineShowHelp(…), hint: (keys) => `${keys} for help` }} />
<MathInput help={false} />
```

##### Toggling `announce` remounts the input

Whether the input has its own live region is decided at mount, so adding or removing `announce` destroys and recreates the core input (giving `ref`/`bind:input` a new object). The core could create or remove its live region when `announce` changes instead.

##### `Input` isn't exported from the component packages

The `ref` (React) and `input` (Svelte) props are typed `Input`, from `@math-libraries/input/dom`. A `{@link Input}` in their comments can't resolve within the component package's reference. Re-exporting `type Input`, `type InputState` and `type EditInfo` from both component packages would let apps type their handlers without a second import, and would let the reference link them.

##### Svelte has no exported props type

React exports `MathInputProps`, and Svelte doesn't. A wrapper component in Svelte has to reach for `ComponentProps<typeof MathInput>`. Exporting `MathInputProps` from both keeps them parallel.

##### Small differences between the two components

React has `defaultValue` and a controlled `value`. Svelte has only a bindable `value` whose first value is the starting contents. React reports preference changes only through `onPreferenceChange`, while Svelte writes a new object back to `preferences`. Both follow their framework's conventions, which seems right; I note it only so the reference pages don't imply they behave the same.

### strands: API notes from the doc comment pass

#### Parsing takes three things that always travel together

`parseStructs(strand, grammar.parselets, context)` is how every caller parses, and every example has to call `resolveGrammar` first and then reach into `.parselets`. The grammar's `names` and `beadTypes` are never passed, so a caller can't get them wrong only because they're unused here.

Proposal: let `parseStructs` take the grammar (or pieces) and make `context` optional, since `{}` is the common case.

```ts
const grammar = resolveGrammar([defaultGrammar()]);
parseStructs(strand, grammar); // context defaults to {}
parseStructs(strand, grammar, { functions: [...] });
```

Keep the parselet-list form for tests if needed, but the reference examples all read better with the grammar.

#### There's no public way to turn text into a strand

Every example that needs a strand imports `chars` from `@math-libraries/strands/fixtures`, a test-fixtures entry point. `writeStrand` has its own private `chars`. A real export such as `strandFromText("2x+1")` (char beads only) would let docs and apps stop importing test fixtures. Related: `@math-libraries/strands/fixtures` (`chars`, `testSerializers`, `bindersGrammar`) is a public entry point that only tests use. Either promote `chars` and hide the rest, or keep fixtures out of `exports`.

#### `GrammarNames` is a wrapper around one field

`GrammarNames` is `{ symbols }`, and `GrammarPieceContents.names` is `Partial<GrammarNames>`, so authors write `names: { symbols: [...] }`. Unless more name kinds are planned, `symbols` could sit directly on the piece and the grammar (`grammar.symbols`). `SerializeLatexOptions.names` is a different shape (`{ functions, symbols }`) under the same name, which is confusing next to `Grammar.names`.

#### `serializeLatex` needs names passed by hand to agree with the parse

To write `sinx` as `\sin x`, the caller has to collect `functionsOf(context).map(f => f.name)` and `grammar.names.symbols` and pass them as `names`. Without them, LaTeX output silently disagrees with how the same strand parses. Proposal: `serializeLatex(strand, beadTypes, { grammar, context })`, or a `names` helper on `Grammar` that already includes the context's functions.

#### Too many position helpers with overlapping jobs

`samePosition`, `samePath`, `sameAddress`, `sharedDepth`, `strandAt`, `slotStrand`, `locateSlot`, `checkPosition` are all exported. `sameAddress(a: object, b: object)` accepts anything, so it type-checks with nonsense. Proposals:

- Type `sameAddress` as `(a: SlotAddress | PathStep, b: SlotAddress | PathStep)`.
- Consider whether `samePath`/`sharedDepth`/`sameAddress` need to be public or belong to the input package, which is their only real user.

#### `PathStep` and `SlotAddress` are the same shapes, written twice

`PathStep` is `SlotAddress & { bead: number }`, but both unions are spelled out by hand. Define `PathStep = SlotAddress & { bead: number }` so they can't drift.

#### Layout builders: inconsistent option placement

`row(options?, ...children)` and `col(options?, ...children)` take options first (detected at runtime by "has no `kind`"), while `rowArray(name, template, options?)`, `colArray` and `grid` take them last. Options first is unusual and makes the overloads harder to read. Proposal: drop the options-first form and add `row.from("right", ...children)` / `col.from("bottom", ...)`, or take options last everywhere.

#### Slot array limits are stored but not enforced here

`min`/`max` (and `minRows` etc.) are only used by `fillSlots` to make the default item count. `bead()` and `fillSlots` keep whatever items are given, even fewer than `min` or more than `max`. If the input enforces them, say so on the type; otherwise a `checkBead` (alongside `checkKnownBeadTypes`) would make them mean something outside the input.

#### `bead()` doesn't validate properties

`BeadType.properties` is a Standard Schema, but `bead()` never runs it, so `bead(char, { value: 3 as any })` makes an invalid bead silently. Either validate in `bead()` (and throw), or document the schema as being for loading stored data only and export a `validateBead`.

#### `unknownBeadType` and `checkKnownBeadTypes` are two names for one check

One returns the first unknown type, the other throws. A single `findUnknownBeadType` (or only the throwing form) would do; the reference has to explain the pair.

#### Binding power constants: nine exports for one scale

`commaBindingPower`, `relationBindingPower`, `sumBindingPower`, `productBindingPower`, `implicitProductBindingPower`, `unaryMinusBindingPower`, `mixedNumberBindingPower`, `scriptBindingPower`. One object, `bindingPowers.sum` etc., would be one reference page that shows the whole scale in order, which is what a parselet author needs to place a level between two others.

#### Parselet exports: lots of single-use names

About 25 parselets are exported one by one (`plusParselet`, `minusParselet`, `timesParselet`, ...). Most authors only need grammar pieces plus the `define…` factories. Consider exporting the built-in parselets under one namespace (`builtinParselets.plus`) or only through their grammar pieces, keeping the `define…Parselet` factories and `consumeBead`/`isChar`/`charOf` as the authoring API.

`defineUnclaimedBeadParselet` is added by `resolveGrammar` automatically; it probably doesn't need to be public.

`leadingClosingBracketParselet` and `unmatchedClosingBracketParselet` are two parselets for two halves of "a closing bracket with no partner". They could be one, or simply part of the bracket parselet.

#### `defineMissingLeftOperandParselet` needs the infix parselets passed back in

An author adding an infix operator must also remember to build a new missing-left-operand parselet with it, or `&3` gets a different issue than `×3` (the package's own test shows this dance). `defineInfixOperatorParselet` could produce both, or the grammar could collect `InfixOperatorParselet.chars` from all pieces when resolving.

#### Bead types that no grammar piece reads

`sum`, `integral`, `limit` and `piecewise` are exported bead types, but the default grammar reports them as `unsupported`. The reference has to say so on `defaultGrammar`. Worth a visible marker (e.g. on the bead type itself) until structs has kinds for them. `limit` also has an `upper` slot only because it shares `bigOperatorSerializers` with `sum` and `integral`; a limit has no upper limit, so its layout could be just `optional("lower")`.

#### `writeStrand` returns `undefined` for whole categories

Relations, sets, intervals, matrices and systems can't be written, and `undefined` doesn't say which part failed. A result with the unwritable node's path would help callers show something useful. The old comment said absolute values are written `abs(x)`; they're written with bars unless their style asks for function notation (now fixed in the comment).

#### `StructsParseResult.rangeAt` vs `locatedAt`

`rangeAt(path)` and `locatedAt(path)?.range` differ only for nodes without beads of their own (rangeAt falls back to the parent's range). Two methods whose difference is that edge case is hard to explain; consider only `locatedAt`, with the fallback range on the located node made explicit (e.g. `range` plus `ownBeads: boolean`).

#### Naming

- `subsup` is the only bead type whose name is an abbreviation that doesn't read as a word; `scripts` would match `scriptsGrammar` and `scriptParselet`.
- `col`/`colArray` vs `ColNode` vs `GridReadBy = "columns"`: "col" and "columns" both appear.
- `fraction` is both a bead type here and a structs builder; `limit`, `matrix`, `system`, `tuple` likewise. An app importing from both packages has to rename on import (the package's own `matrixParselet` does `matrix as matrixBead`). A `…Bead` suffix on bead types, or a namespace, would avoid it.

#### Structs experience

- Writing comments for `fractionParselet`: integer over integer gives a `rational` with fraction style, but 1/0 gives a `divide`. So the same bead shape can produce two kinds depending on values, and anything downstream that wants "the fraction" has to check both. It's the right call for correctness (no rational with a zero denominator), but it's a visible seam.
- `mixedNumberParselet` has to call `spellRational` to recover the numerator and denominator as written from a rational with fraction style. The rational stores value and scale, not the digits typed, so getting "what the user wrote" back takes a helper. Convenient that the helper exists; awkward that a parselet needs it right after another parselet built the node.
- `radicalParselet` marks a written index of 2 with `showIndex: true` so `√` and `²√` stay distinct. Style carrying "how it was typed" worked well here.
- `relationParselet` rebuilds a whole `chain` each time a relation is added (flattening `operands`/`operators`), because a relation stores operands and operators as parallel arrays. Appending one link is clumsy with that shape; a list of `{ operator, right }` links would make this a push.
- `joinOperation` compares styles with `JSON.stringify` to decide whether to flatten, which depends on key order in style objects. Works because the builders make styles consistently, but it's fragile.

### API notes: packages/input core (src/*.ts)

#### Public functions that take unexported types

- `addOptionalSlot`, `clipboardOf` and others take a `NavigationConfig`, which isn't exported. A reader of the reference sees a parameter type they can't name or click. Either export it or type the parameter as `Pick<InputConfig, "beadTypes">` (which is what it is). Same for `ReadingConfig`.

#### Beads: drawing and reading

- `BeadReading.speech` is typed as `BeadReader<T>["speech"]`, but `BeadReader` isn't exported, so the reference can't show what `speech` takes. Inline the function type in `BeadReading` (or export `BeadReader`). The split between `BeadReading` (what authors write) and `BeadReader` (the filled-in internal form) is an implementation detail that leaks through this one type reference.
- `renderSlot` / `SlotMarker` and `readSlot` / `SpeechSlotMarker` are parallel: same `{ kind: "slot", address }` shape, same "name or address" argument. That's good. Their names don't make the pairing obvious, though: `renderSlot` reads as "render this slot now", when it only marks where it goes. `slotHere()` / `readSlotHere()`, or `slotMarker()` / `speechSlotMarker()`, would say what they return. Low priority; the pairing is the valuable part.
- `bigOperator(className, sign, drop?)` takes three positional strings. An options object (`bigOperator({ className, sign, drop })`) would read better at the call site, and `drop` as a positional string like `"0.35em"` is hard to guess.
- `underOver(sign, bead)` takes the bead but only reads `bead.slots.upper/lower`, and is tied to those slot names. Since it's meant as a building block for plugin authors' own big operators, it could take the two strands, or slot names, rather than a bead with fixed slot names.
- `limitSlots` is a constant shaped for one bead type layout (`upper`/`lower`). Fine, but it's one of several tiny exports (`limitSlots`, `ordinal`) that exist because built-ins needed them. `ordinal` in particular is a generic English helper with no math-input meaning; consider keeping it internal.
- `nestingDepth(bead, type, { counts })` is a good helper. The name doesn't say "of the same type" or that it counts the bead itself; `sameTypeNestingDepth` is clunky, but the 1-based count surprised me (a lone fraction is depth 1).

#### Drawing helpers

- `StackOptions`, `BesideOptions`, `CellsOptions`, `MarkOptions` and `CharacterMarkOptions` all mix layout options with arbitrary attributes through `[attribute: string]: unknown`. A typo such as `{ baselne: "centered" }` type-checks and silently becomes an HTML attribute, and the reference has to say "other keys are attributes" on every one. Proposal: a separate `attributes` key, the same shape `h` uses:
  ```ts
  stack(parts, { baseline: "centered", attributes: { class: "math-sum" } });
  ```
- `mark` has two overloads with two option types (`CharacterMarkOptions` vs `MarkOptions`) that differ in one key each (`shape` vs `side`). One `MarkOptions { shape?, side? }` would be simpler, with `side` ignored or allowed for characters.
- `Side` isn't exported though `MarkOptions.side` uses it; the reference shows an unclickable type.
- `barShape` is the only exported built-in shape. `parenShape`, `bracketShape` etc. are module-level exports that aren't re-exported. If a plugin author wants a custom bracket that falls back to the built-in paren, they can't name it. Either export them all or none (and let `mark("(")` be the only way in).
- `markCharacters` mixes two lists in one: characters with a built-in shape, and characters only a math font can draw. The comment needs a table to explain which is which. Two lists, or a record `{ char: { builtInShape: boolean } }`, would carry this in data.
- `cells` throws at runtime for a mark, while `CellPart` already excludes marks in the type. Good; the runtime check is a backstop.
- `stack`'s `baseline: { index, at }` counts parts "as passed, absent optional slots included", which is easy to get wrong. Letting the baseline part be marked in place (e.g. `baselinePart(renderSlot("x"))`) would remove the index entirely.

#### Keys, overlays and views

- Modifiers come in three shapes: `KeyPress` and `PointerModifiers` spell them as four booleans, while `ShortcutKeys.modifiers` is a `Modifier[]`. One representation (probably the array or a set, since order matters for display) would be simpler to learn.
- `KeyPress` has optional modifier booleans (`shift?: boolean`) while `PointerModifiers` has required ones. Same concept, two shapes. Make `PointerModifiers` the one type and have `KeyPress` extend `Partial<PointerModifiers>`, or name it `Modifiers` and share it.
- `KeyEntry` packs a small grammar into a string (`"Mod+Shift+z"`, `"Ctrl++"`, physical keys by `KeyboardEvent.code`), plus the "characters tolerate Shift/Alt/AltGr" rule. The rules are reasonable but invisible in the type; it took the longest comment in this area to explain. Template-literal types for the modifier prefix would at least catch `"Cmd+z"` (a likely mistake) at compile time instead of at runtime.
- `defineKeyHandler` takes `keys` as one entry or a list, while `KeyHandler.keys` is always a list. Fine, but `defineKeyHandler` adds nothing else; a `KeyHandler` literal would do. If it stays, it could be the place where keys are parsed and checked once, so a bad modifier throws at definition time.
- `OverlaySource` and `SemanticStyleSource` (`{ plugin, overlays }`, `{ plugin, semanticStyles }`) are shapes inside `InputConfig` that only `resolvePlugins` makes. They're exported only because `InputConfig` is. If `InputConfig` were opaque to input authors (they get it from `resolvePlugins` and pass it on), half the exported config types could go.
- `PluginView.drag` shows any plugin's drag to every plugin, so each plugin has to compare `drag.plugin` to its own name. A view that only shows the plugin's own drag (`view.drag` = this plugin's, or `undefined`) would remove that check from every overlay.
- `BeadRun` accepts a `LocatedNode`, a `BeadAnchor` or a `RangeAnchor`, told apart by which keys are present. `SemanticStyle.at` adds `BeadGroup` to that. A discriminant (`kind`) or a single normalised form (`RangeAnchor`, with `rangeAnchorOf` for the rest) would be easier to reason about.
- `rangeAnchorOf` silently takes the path from `start` and assumes `end` is in the same strand. A `PositionRange` that spans strands gives a wrong anchor without an error.

#### Plugins and config

- `BeadOverride` says "each entry replaces the original whole; spread the original to change part of it", but the built-in bead definitions (`fractionBead`, `radicalBead`, …) aren't exported from the package, so an input author can't spread them. Either export the built-in definitions, or let `read` overrides merge (`{ fraction: { read: { name: "ratio" } } }` keeping the original slots and speech).
- There are many "Any…" and "Untyped…" exports (`AnyBeadDefinition`, `AnyPlugin`, `AnyPluginFactory`, `UntypedBeadOverride`, `UntypedOverrides`) plus type-level helpers (`PluginBeads`, `BeadsIn`, `PresetPlugins`). They exist to make `Overrides<typeof defaults>` infer. For a reader of the reference they're noise: 8 of the ~17 plugin exports are type plumbing. Consider exporting only `MathPlugin`, `PluginFactory`, `PluginList`, `Overrides`, `definePlugin`, `definePreset`, `resolvePlugins`, and keeping the rest internal (TypeScript will still show them in hovers).
- `MathPlugin.replaces` is a field set by `replace(…)` (from `@math-libraries/parse`) and read by `resolvePlugins`. It's an implementation flag on a public type; a plugin author never sets it. Same for `plugins` (only presets).
- `PluginContents.overrides` is typed `UntypedOverrides` and the comment says to add `satisfies Overrides<…>` yourself. `definePlugin` could type it from the plugin's own `Beads` by default, so a plugin's overrides of its own bead types are checked without the extra step.
- `resolvePlugins(list, overrides)` returns a config without a grammar, and every caller then spreads `{ ...resolvePlugins(…), grammar: resolveGrammar(…) }`. A `grammar` option on `resolvePlugins` (or a single `createConfig({ plugins, grammar, overrides })`) would make the common case one call.
- `checkConfig` runs in `resolvePlugins` and again (cached) in `handleKeyPress` and `act`. That's fine, but it means an `InputConfig` object literal built by hand is "valid until first key press". If configs only came from `resolvePlugins`, `InputConfig` could be an opaque type and the re-check would go.
- `InputContext` vs `InputConfig` is a useful split (fixed vs changing), but the names are one letter apart in meaning. `InputSurroundings` or `InputEnvironment` would be harder to confuse; at minimum the reference should keep linking the two.
- `InputConfig.helpOrder` duplicates `keyHandlers` and `shorthands` in another order. Storing the plugin order once (e.g. each key handler tagged with its plugin index) would avoid two lists that must agree.

#### Preferences and ranges

- Preferences take five exports to explain one idea (`PreferenceOption`, `PreferenceOptions`, `PreferenceChoices`, `resolvePreference`, `effectivePreference`, plus `preferenceValues` and `defaultPreferences`). `resolvePreference` and `effectivePreference` are only needed by whoever builds a help screen or DOM layer, i.e. this package's own `dom` entry. Consider moving them (and `PreferenceChoices`) to `@math-libraries/input/dom` or keeping them internal, so the main entry shows only what an input author configures: `PreferenceOptions`, `PreferenceStore`, `memoryPreferenceStore`.
- `defaultPreferences` and `preferenceValues` both encode the default (the latter by putting it first). One source would do: `preferenceValues` alone, with the default being `[0]`, or a single `{ verbosity: { values, default } }` table.
- `PreferenceStore.get()` returns `unknown` while `set` takes `T`. The comment has to explain why. That's honest (stores can hold stale data), but `effectivePreference` exists to clean it up; a store could take a validator instead.
- The `SlotRange` comment in the source said "the block doesn't cover all of it", which contradicts CONTEXT.md and the code (a slot range can cover every slot). I followed CONTEXT.md; the old wording should not come back.
- `SlotRangeDirection` uses `"ltr" | "rtl"` and `"ttb" | "btt"` while `StrandRange.direction` uses `"ltr" | "rtl"` only. Fine, but "ltr" in a strand range means reading order, not visual left-to-right (an integral's limits read lower-then-upper). A name like `"forward" | "backward"` for strand ranges would avoid implying screen direction.
- `rangeOf(root, selection, config)` needs a config only to find bead layouts. Every caller has an `InputState` and an `InputConfig`; `rangeOf(state, config)` would match the other helpers (`clipboardOf(state, …)`, `deleteRange(state, …)`).

#### Edit helpers, review readings, state

- The edit helpers come in two copies: pure functions (`insert`, `deleteRange`, `wrap`, `unwrap`, `addSlotArrayItem`, `resizeGrid`, …) and the same names as `Transaction` actions. Plugin authors only ever need the actions; the pure functions are for code that edits a state outside a transaction. Their signatures differ in ways that are easy to trip on: the pure ones take `config` as a trailing argument and return `S | undefined`, the actions return `boolean`. Consider exporting the pure helpers from a separate entry (`@math-libraries/input/edits`) so the main reference shows one way to edit.
- Several helpers take the "slot path" convention (`slotPath`: path to the strand, then one step naming the bead and slot) while others take `(path, index)` (`unwrap`), `{ path, bead, array }` (`GridLocation`), `{ path, start, end }` (`replaceRange`), or `BeadAnchor { path, index }`. That's five ways to point at a bead or slot. Standardising on `BeadAnchor` for "this bead" and a `SlotPath` type for "this slot" would make the helpers read alike.
- `SlotArrayRemoval` is an alias of `SlotArrayGrowth`. One name (`SlotArrayPart = "item" | "row" | "col"`) would do.
- `inSameItem(address, other, removal)` is a small predicate used by removal logic; the name reads as "same item" but it also means "same row" or "same column" depending on the third argument. Probably shouldn't be public.
- `presentSlots` and `PresentSlot` are public mostly for built-ins. Same for `chunkBoundary`/`ChunkConfig`.
- `wrap(state, range, wrapper, slot, caretIn)` takes two positional strings that are both slot names. An options object (`{ into: "body", caretIn: "body" }`) would be clearer at the call site.
- `replaceNode` takes a `parse` callback even though a transaction already has `tx.parsed`; the pure function needs it, the action doesn't. Fine, but the callback's contract ("parses a root strand as the input does") is something only the package knows how to build, which argues for the pure function being internal.
- The four review readings (`readAll`, `whereAmI`, `readCurrentSlot`, `readSelection`) each take `(state, config, options)` with `ReviewOptions`, which is the same as `ReadAloudOptions`. One type would do (`ReviewOptions = ReadAloudOptions`).
- `readAll(state)` is `readAloud(state.root, …)`; one of the two is redundant for API users.
- `Snapshot` vs `InputState`: helpers are generic over `S extends Snapshot` so they keep `history`. That's neat, but a reader of the reference sees `S extends Snapshot` everywhere and has to work out why. A sentence in a guide would help more than in each comment.
- `HandledKeyPress` is an alias of `TransactionResult`. Two names for one thing; drop the alias.
- `act(state, config, context, body)` and `handleKeyPress(state, press, config, context)` order their arguments differently (`press` second vs `body` last). Matching orders would make the pair easier to remember.
- `ordinal`, `limitSlots` and the section-name constants (`reviewSection` etc.) are strings and helpers built-ins share. The section names are useful to plugin authors; `ordinal` isn't math-input-specific at all.

### API notes: `@math-libraries/input` plugins and presets

Area: `packages/input/src/plugins/**`, `packages/input/src/presets/**`.

#### Too many exported key handlers

To let an input author drop one built-in key handler, every one is exported (`moveLeft` … `moveEnd`, `backspace`, `forwardDelete`, `copy`, `cut`, `paste`, `undo`, `redo`, `addRow`, `addColumn`, `superscript`, `subscript`, the five review commands, …), and so is a group array for each file (`moveKeyHandlers`, `chunkKeyHandlers`, `undoKeyHandlers`, `clipboardKeyHandlers`, `deleteKeyHandlers`, `slotArrayKeyHandlers`, `scriptKeyHandlers`, `reviewKeyHandlers`). That's about 40 exports whose reference pages say nearly the same thing, and the group arrays duplicate the individual ones.

Proposal: give key handlers an optional `name` (the help screen already has one for most) and let plugins take an `omit` list, so the exports can shrink to the ones worth reusing:

```ts
defaults({ editing: { omit: ["selectAll", "addColumn"] } });
```

At least, drop the group arrays: `editing` and `screenReader` are the only real users, and an author who wants "everything but X" filters the plugin's own `keyHandlers`.

#### Inconsistent key handler names

`showHelpKeyHandler` says "KeyHandler", `readAllCommand` says "Command", `cycleVerbosity` and `undo` say neither. `backspace` names the key and `forwardDelete` names the action. Pick one style, for example action names with no suffix: `readAll`, `whereAmI`, `readSlot`, `readSelection`, `showHelp`, `deleteBackward` / `deleteForward`.

#### `fractions` options: two names for one thing

`FractionsOptions.numeratorRule` and `defineSlashFraction({ numerator })` are the same function under two names, and `slashKey: false` is a third knob on the same key. Following the repo's "default + define" rule, the plugin could take the key handler itself:

```ts
fractions({ slashKey: false });
fractions({ slashKey: defineSlashFraction({ numerator: myRule }) });
```

and drop `numeratorRule`. `numeratorOperators` is exported but nothing can be configured with it: `defaultNumerator` always uses the built-in list. Either make it an input (`defineNumeratorRule({ stopAt: [...] })`) or stop exporting it.

#### The help key lives in `screenReader`

`showHelpKeyHandler` opens the help screen, which also holds user preferences that sighted keyboard users want. It ships in the `screenReader` plugin, so `defaults({ screenReader: false })` silently removes the help screen and its hint. A separate `help` plugin (or putting it in `editing`) would match what it does.

#### `typeCharacter` needs `fallback: true` to be reused safely

`typing` adds `{ ...typeCharacter, fallback: true }`. The exported `typeCharacter` isn't marked, so a plugin that reuses it as-is takes every key before later handlers. Export it already marked, or make `fallback` part of `defineKeyHandler`'s definition.

#### `requires: ["typing"]` is really "needs the char bead"

`greek`, `symbols` and `radicals` require the `typing` plugin because their shorthands match or insert `char` beads. `defaults({ typing: false })` therefore throws unless those are turned off too, which an author can only learn from the error. If `char` were a core bead type (or its own tiny plugin), the requirement would say what it means and `typing` could be turned off on its own (for example, for an on-screen keypad).

#### Stylesheets per plugin are hard to predict

`defaults.css` includes `bracket-depth.css` (plugin off by default) and `caret-matches.css`, but not `parameter-colors.css` (plugin on by default), `matrix-resizing.css` or `scrubbable-decimals.css`. Every plugin comment has to list its stylesheet and whether `defaults.css` has it. A simple rule would remove that: "`defaults.css` styles everything `defaults()` can turn on; opt-in plugins (`matrixResizing`, `scrubbableDecimals`) each have one file named after them." Whether `parameters` colors anything should then be a plugin option or a CSS custom property, not a separate import.

#### Four handle factories with one signature

`matrixResizeCorner`, `matrixResizeCircle`, `matrixResizeTriangle` and `matrixResizeGrip` each take `{ size, color }` and differ only in a class name, plus `defaultMatrixResizeHandle` is `matrixResizeCorner()`. One function would be easier to find and document:

```ts
matrixResizing({
  handle: matrixResizeHandle({ shape: "grip", color: "steelblue" }),
});
```

`MatrixResizeSizeLabel` is a placement, not a label; `sizeLabel: "below"` reads fine at the call site, but the type could be `MatrixResizeSizeLabelPlacement` or inline.

#### Plugins with no way to create their bead

`systems` and `piecewiseFunctions` bring bead types, but no shorthand, key or action makes one, so a user can only get a system or a piecewise function from a paste or app code. Either add shorthands (`cases`, `system`) or say in the plugins that they're display-only for now. Their comments now say so.

#### `screenReader` options vs `defineNameReader`

`defineNameReader(spokenFunctions)` takes a positional map, while the other `define*` functions take an options object (`defineSlashFraction({ numerator })`). `defineNameReader({ spokenFunctions })` would match, and would leave room for more options.

#### Small inconsistencies found while documenting

- `plugins/greek/index.ts` has a second, unused copy of `symbolShorthands` (the exported one is in `plugins/symbols`). Dead code.
- The old `symbols` comment said parsing ∞ was "the `names` plugin's"; `names` is a styler and parses nothing. The grammar parses ∞. Fixed in the new comment.
- `mixedNumberReader` accepts a denominator of 1 ("3 1/1"), while the fraction bead only reads denominators 2–99 as ordinals, so "3 and StartFraction 1 Over 1 EndFraction" is possible. Harmless, but the two digit rules could share one helper.
- `addColumn` takes `,` inside any grid cell, so a matrix entry can't contain a typed comma (for example a decimal comma or a coordinate pair). Worth a user preference or a different key someday.
- The built-in bead definitions (`fractionBead`, `matrixBead`, …) aren't exported, so a plugin author can't reuse a built-in bead type in another plugin; they can only override how it's drawn or read. Probably intended, but the reference never says how to get "a fraction bead" outside `fractions`.

#### Structs experience

- `uprightNames` needs to set the `d`s of `dy/dx` upright. The grammar parses a Leibniz derivative written as a fraction as `divide(multiply(d, y), multiply(d, x))`, so the plugin walks `apply` nodes by operator and argument index to find symbols named `d`. The structs have a `derivative` node, but the parse doesn't produce it for this spelling, so every consumer that cares about derivatives must repeat this pattern match. A `derivative` node from the parse (with the spelling kept in style) would remove it.
- `caretMatches` and `parameters` were easy to write because located nodes have `boundBy()` returning `{ binder, index }`: matching occurrences of a bound variable is one comparison.
- `names` uses `symbolKey(node)` to get `v_max` for a subscripted symbol, which matches what a user would write in CSS. Easy.
- `uprightNames` reads `context.indexed` to decide whether a subscript is an index or part of a name. That one field carries a lot of meaning; a helper like `isIndexed(context, name)` would make call sites clearer.

### API notes: `@math-libraries/input/dom` and `@math-libraries/input/fixtures`

#### `input/dom`

##### 1. `Input.showHelp` is a setting that looks like a method

`input.showHelp` is the configured help-screen function, typed `(input: Input) => void`. Reading it at a call site, `input.showHelp()` looks like it opens help, but it needs the input passed back to itself (`input.showHelp(input)`), and the supported way to open help from code is `input.act((tx) => tx.showHelp())`. The comment had to explain this.

Proposal: rename the setting and keep a real method.

```ts
createInput("#answer", { helpScreen: defineShowHelp({ title: "Keys" }) });
input.helpScreen = defaultShowHelp; // the setting
input.showHelp(); // opens it
```

`defineShowHelp` / `defaultShowHelp` could then become `defineHelpScreen` / `defaultHelpScreen`.

##### 2. Three ways to change plugins and overrides, and one of them can't be used alone

`input.plugins = …` checks the new plugins against the current overrides, so swapping to plugins without a bead type the overrides name throws, and you have to know to use `setPlugins(plugins, overrides)` instead. `input.overrides = …` is the third way. The comment for `plugins` has to send readers to `setPlugins`.

Proposal: one way to reconfigure, matching the options object, applied atomically.

```ts
input.configure({
  plugins: [defaults(), myPlugin()],
  overrides: { fraction: { read } },
});
input.configure({ grammar: null });
```

Keep `input.plugins`, `input.overrides` and friends as read-only getters. The same `configure` could take `grammar`, `structsContext`, `label`, `platform`, `font`, `preferenceOptions`, so the setter list on `Input` collapses into one method plus getters.

##### 3. `value` and `state` in `CreateInputOptions` overlap silently

Both can be given; `state` wins without a word. The React and Svelte components also have `value`/`defaultValue`.

Proposal: either throw when both are given, or take one option, `initial: Strand | InputState`. Throwing is the smaller change.

##### 4. Possible bug: setting `input.structsContext` doesn't redraw

The setter only stores the new context. Drawing (semantic styles such as upright function names, line 676 of `create-input.ts`) parses with `structsContext`, but nothing redraws after the setter, so styles and chunking stay stale until the next edit. The `grammar` setter does call `applyConfig`. Not verified in a browser; worth a test. The comment now says "A new context is used the next time the contents are parsed", which is true either way but would be simpler to state if the setter redrew.

##### 5. Holding a transaction takes boilerplate for the common case

The common case is a slider: hold on the first `input` event, update on each, commit on `change`. Because any other edit commits the hold and a later `update` then throws, a correct caller writes `if (!held?.active) held = input.hold()` before every update (see the `HeldTransaction` example). Every caller will need that line.

Proposal: let the handle restart itself, or make holding implicit in a call that takes the body.

```ts
// Option A: update() on an ended hold starts a new one from the current state.
const held = input.hold();
slider.oninput = () => held.update((tx) => tx.insert(digitsOf(slider.value)));
slider.onchange = () => held.commit();

// Option B: no handle.
slider.oninput = () => input.preview((tx) => tx.insert(digitsOf(slider.value)));
slider.onchange = () => input.commitPreview();
```

##### 6. The default preference store is shared site-wide

With no store given, each user preference is kept in `localStorage["math-input:<name>"]`, shared by every input on the site and across tabs. That's a reasonable choice for screen reader settings but surprising as a silent default for an embeddable component (two unrelated widgets on one origin share it, and tests leak state through it). The option's doc has to warn about it.

Proposal: keep it, but name it in the API so it's visible: `preferenceOptions: { store: "local" | "memory" | PreferenceStore }` at the top level, applying to every preference, with `"local"` the default. That also removes the need to set `store` once per preference when an app wants all of them in its own storage.

##### 7. Store types don't say what they hold

- `localStoragePreferenceStore<T>(key)` returns `PreferenceStore<T>` but returns whatever JSON is stored, unchecked. The input checks the value against the allowed values (`effectivePreference`), so nothing breaks, but the `T` is a promise the store doesn't keep. `PreferenceStore<unknown>` would be honest.
- `defaultPreferenceStore<K>(name: K)` takes a generic `K` and then returns `PreferenceStore<unknown>`. Either drop the generic or return `PreferenceStore<Preferences[K]>`.

##### 8. `font` is half of a two-step setup

`font: "stix-two"` only sets an attribute; the app must also import `@math-libraries/input/fonts/stix-two.css`, and only a console warning catches the mismatch. That's fine for bundlers, but the option name doesn't hint at it. Consider `fontStylesheet`-style naming, or have the font CSS register itself (a custom property the input reads) so the option isn't needed at all when only one font is loaded.

##### 9. Small things

- `EditInfo` has one field, `held`. Fine for now; if it stays one field, the listener could get `(state, held)`.
- `InputEventMap` events carry the whole `InputState` for both events. Fine.
- `HelpItem.keys` gives a shorthand its letters twice (`label` and `spoken` are the same). Harmless.

#### `input/fixtures`

##### 10. The fixtures entry point is test data in the public reference

`@math-libraries/input/fixtures` exposes 4,000+ lines of scenarios, test bead types and helper types (`Scenario`, `EditingScenario`, `ExpectedAnnouncement`, …). Its only users are the playground and tests, but the reference generator lists it beside the real API, so readers see `accent`, `longDivision` and `fixtureOverrides` next to `createInput`. The same applies to `@math-libraries/strands/fixtures`.

Proposal: either mark the subpath as internal so the generator skips it (an `@internal` module comment, or a list in `apps/docs/scripts/reference/packages.ts`), or move these into a private workspace package (`@math-libraries/test-fixtures`) that the playground depends on.

##### 11. The test bead types ship without a plugin, so the playground writes its own

`fixtures` exports the bead types (`accent`, `tuple`, …) but its plugin (`fixtureBeads` in `fixtures/plugin.ts`) isn't exported, so `apps/playground/src/plugins.ts` defines a second plugin for the same bead types with different drawings and readings. `fixtureOverrides` exists only to make that second plugin read the way the first does, so scenarios' expected announcements match.

Proposal: export one plugin for the fixture bead types (with the playground's nicer drawings) and drop `fixtureOverrides`.

##### 12. Two scenario shapes for one idea

`Scenario` (movement) and `EditingScenario` (editing) share ten fields but name the step parts differently: `ScenarioStep` has `key: MoveKey`, `shift`, `expected`; `EditingStep` has `press: StepPress`, `selection`, optional `root`. A movement is an editing step whose contents don't change.

Proposal: one `Scenario` type with `EditingStep` steps (`press: "ArrowLeft"` with `shift` folded into the press), and `range` added as an optional check on any step. The playground's `Scenario.svelte` would then show one kind.
