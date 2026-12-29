# Structs

Shared data types for mathematical expressions, relations, sets, and objects, used by `compute` and `check`. The designs are an experiment and expected to change; see `docs/agents/math-packages.md`.

## Language

**Node**:
One plain, readonly, JSON-serializable value in a tree of math. Every struct is a node.
_Avoid_: Expression (an expression is one use of nodes), AST, term

**Canonical shape**:
The one shape a tree has however it was spelled (structs ADR 0001): a spelling never changes a node's shape, only its style. Subtraction is a sum with a negated term, so `a − b` is `add(a, negate(b))` and `a + −b` is the same tree with `afterPlus` on the `negate`. `±` is unary only, so `a ± b` is `add(a, plusMinus(b))`, the same shape. A minus on a rational that isn't negative folds into the number, so `−2` is the rational −2, but `−(−2)` stays a negation. Sums flatten unless grouped, so `a + b − c` is one sum of three terms. `√x` is `root(x, 2)`, with the index unwritten. Builders build canonical shapes, and `validate` reports a negation of a literal it should have folded. Canonical isn't simplified: `2/4` written as a division stays a division and `x + 0` keeps its `+ 0`, and simplifying is `compute`'s job.
_Avoid_: Normal form, simplified, structural

**Style**:
Strictly typed information on a node about how it was written, such as a decimal's places, parentheses around it, implicit multiplication, or a column vector. Style is typed per kind, and per operator for an `apply`, so a style that means nothing on its node (a multiplication sign on a sum) doesn't typecheck. Every field is optional, and leaving it out means the default spelling, which no field names. Style also guides output, so `compute` carries it through operations.
_Avoid_: Metadata, form, format, presentation

**Structural key**:
A string from `keyOf` that two trees share exactly when they are `equals`: style is left out and the order of an object's fields doesn't matter. Packages compare or memoize trees by structure with it rather than keying them their own way. `contextKey` is the same for a `Context`: two contexts that say the same things share one, as the input's parse cache uses.
_Avoid_: Hash, JSON key

**Symbol key**:
The name a symbol goes by in a lookup such as a scope, from `symbolKey`: its name, with a subscript after an underscore, so `x₁` is `"x_1"`.
_Avoid_: Scope name

**Rational**:
An exact number, stored in lowest terms as integer strings. Decimals, fractions, percentages, mixed numbers and scientific notation are all rationals with different styles, and the style holds formatting choices only, never the value again: `0.50` is ½ with `places: 2`, `2/4` is ½ with `scale: "2"`, and `1.2 × 10³` is 1200 with `exponent: 3`, its mantissa worked out from the value. With no style a rational is written as an integer or, with its minus outside the bar, a fraction, so `integer(0)` and a parsed `0` are identical. `spellRational` gives the digits a rational is written with.
_Avoid_: Fraction (a fraction is one style of rational), decimal

**Approximate number**:
A number known only to some significant digits, such as a numeric evaluation of π. Never treated as exact.
_Avoid_: Float, decimal

**Symbol**:
A name with no fixed meaning, optionally with a subscript. The node type is `SymbolNode`.
_Avoid_: Variable (a symbol is a variable only when a context says so), identifier

**Known constant**:
A name with a fixed meaning that no context can rebind: numbers like π, sets like ℝ, and built-in functions like sin. Each is listed once, in the `knownConstants` table, which says whether it's a number, a set or a function; `ConstantName` and `knownFunctions` come from it.
_Avoid_: Builtin, reserved word

**Grouped**:
Written inside one or more pairs of grouping brackets: parentheses, square brackets, or braces. Any kind of node can be grouped, as in `(x)`, `(-3)`, or `(sin x)²`. `grouped` is the list of brackets, outermost first, so `((x))` keeps both pairs as `["round", "round"]`. The brackets are style, so a grouped node equals the same node ungrouped, and `x`, `(x)` and `((x))` are one node. Since brackets don't change what a node means, `grouped` is read only where brackets change how what's around them is written or read: by printers and source maps; by the sum-flattening rule, as a sum (and in parsing, any associative operation) takes a grouped one of the same operator as one term rather than spreading it into its own; and by parselets where brackets end a construct that reads up to them, so `3(½)` is a product rather than a mixed number, `(x)₁` isn't a subscripted symbol, `(1 < x) < 3` isn't one chain, and `a + (−b)` isn't `afterPlus`. `equals` never reads it, and compute only through the builders.
_Avoid_: Parenthesized (the brackets may be square or curly), wrapped

**Logarithm base**:
The optional second argument of a call of the known constant `log`: `log₂ x` is `log` called on `x` and `2`. With no second argument the base is 10. It stays positional rather than a field of its own, and `logBase` reads it; the `knownConstants` table gives `log` one or two arguments and every other known function one, which `validate` checks.
_Avoid_: Subscript (that's how a base is written, not what it is)

**Operator**:
An operation applied by an `apply` node, identified by an id and described by an operator definition (arity, commutativity, and so on) in a registry. The definition says what the operator means, not how it's written: binding power and spelling belong to each way of writing math. The only spelling a definition carries is the optional `debugSymbol`, `debugNotation`, and `debugPrecedence`, used only by `toDebugString`; without them an operator prints as `id(args)`.
_Avoid_: Function (functions are called with `call`), op

**Sign**:
The operator `sign`, written sgn x: −1, 0 or 1 as its argument is negative, zero or positive, so `x = sgn(x)·|x|`. Not the `sign` style field of a product (its multiplication sign) or of a fraction (where its minus is written).
_Avoid_: Signum

**Relation**:
A chain such as `1 < x ≤ 3`. An equation is a relation with one `=`.
_Avoid_: Comparison, constraint

**Condition**:
Something that holds or doesn't once its symbols have values: a relation, a system, or `and`, `or` and `not` of conditions (`isCondition`). A list of conditions means all of them hold; an `or` says any of them does, as in `x < 0 ∨ x + 1 < 0`. `and`, `or` and `not` are written `∧`, `∨` and `¬` unless their style asks for words.
_Avoid_: Predicate, boolean

**Context**:
A separate value describing what the symbols in a tree mean: which are variables and over what domains, which have subscripts that are indices, which names are functions (function declarations, each saying whether its parentheses are required, by default the known functions), which of the letters `e` and `i` are constants (a letter constant), and which extra operators exist. Never stored in a tree.
_Avoid_: Scope (a scope is a parser's, in the parse context), environment

**Letter constant**:
A constant written as a single letter that could just as well be a symbol: `e` (Euler's number) or `i` (the imaginary unit). The context's `constants` say which are constants, by default both, and a letter the context declares as a variable or function never is one. Other constants, such as `π`, `∞` or `sin`, are written unambiguously.
_Avoid_: Reserved letter, special symbol

**Binder**:
A node that binds variables in part of its tree: a lambda binds its parameters, a set-builder binds its bindings, a limit binds its variable in its body (not in its point), so do a definite integral, a summation and a product over an index (not in their bounds), and a function definition `f(x, y) = body` (a relation `=` whose left side is a call of a symbol on distinct symbols) binds the call's arguments in its right side. Structs sees every binder in one shape, `{ bound, body }` (internally, `binderOf`): the symbols it binds and the children they're bound in, so a set-builder's element and conditions are one body, and its domains, like a limit's point, are outside it. `freeSymbols`, `bindingAt` and `substitute` walk binders only through it. A symbol not bound by any binder is **free**. A derivative is not a binder: its value depends on its variables, so they stay free. Nor is an indefinite integral, for the same reason.
_Avoid_: Scope (a scope is a parser's, in the parse context)

**Path**:
The property names and array indices leading from a root node to a node inside it, such as `["args", 1]`. How diagnostics will point at part of an answer.
_Avoid_: Location, address, span

**Derivative**:
The derivative of an expression with respect to a list of variables, one per differentiation, as written: `d/dx (x²)`, `dy/dx`, `y′`, `ẏ` or `∂²f/∂x∂y`. The order is the list's length. How it's written (operator, fraction, primes, dots, ∂) is style.
_Avoid_: Differential, d/dx node

**Function derivative**:
The derivative of a function, a function itself: `f′`, or `f⁽⁴⁾`. `f′(x)` is a call of it, which isn't the derivative of the call `f(x)`, since `f′(2x)` is not `d/dx f(2x)`.
_Avoid_: Prime (a prime is one way to write a derivative of either kind)

**Limit**:
The value `body` approaches as `variable` approaches `point`, from both sides or one (`side`, which is part of the value, not style). `point` may be `∞` or `−∞`.

**Integral**:
The integral of `body` with respect to `variable`, as written: indefinite, `∫ x² dx`, or definite, `∫₀¹ x² dx`, with `bounds` from `lower` to `upper`, either of which may be `∞` or `−∞`. A definite integral binds its variable in its body; an indefinite one is a function of its variable, as a derivative is.
_Avoid_: Antiderivative (that's what integrating an indefinite integral gives), integrand (that's the body)

**Summation**:
A sum in sigma notation, `∑_{n=1}^5 n²`: `body` added up as `variable`, its index, steps by one from `lower` to `upper`, its `bounds`. The index is bound in the body. A sum written out with `+` is an `add` apply, not a summation.
_Avoid_: Sum (that's terms joined by `+`), series, sigma

**Product**:
A product over an index, `∏_{n=1}^5 n²`: `body` multiplied together as `variable`, its index, steps by one from `lower` to `upper`, its `bounds`. The index is bound in the body, as a summation's is. A product written out with factors is a `multiply` apply, not a `product`.
_Avoid_: Multiplication (that's `multiply`), pi

**Piecewise**:
A value given by cases, `{ −x if x < 0; x if x ≥ 0 }`: each case a `value` and the condition it applies under. The first case whose condition holds gives the value, so overlapping cases are allowed and the earlier one wins. `otherwise` is the value where none holds, and without it there's no value there. A last condition written out is a case, and neither form is turned into the other.
_Avoid_: Cases (those are its parts), else, default

**Substitute**:
Put nodes in for free symbols, respecting binders: bound symbols are left alone, and a binder's variable is renamed (with a numbered subscript) where a replacement would be captured. A derivative's variables can't be substituted before differentiating, since `d/dx x²` at 3 is 6, not `d/dx 9`, so `substitute` throws there. Packages should substitute with it, not by replacing symbols with `mapNodes`.
_Avoid_: Replace (that's `replaceAt`, by path), plug in

**Total builder**:
A builder that never throws on math, however meaningless (structs ADR 0003). Where a request has no rational meaning it builds the honest node, so `fraction(1, 0)` is the division `1 / 0`, and a ragged matrix or an unfinished chain is built as given. Only a malformed literal, such as `decimal("1.2.3")` or `integer(2 ** 60)`, still throws: that's a mistake in the calling code, which no node could stand for.
_Avoid_: Safe builder, lenient

**Problem**:
Something wrong with a node that its builder built anyway, as `validate(node, context)` reports it: a `kind`, the `path` to the node, and a `message`. Wrong arity, unknown operators, a style somewhere it isn't valid (such as `afterPlus` anywhere but a later term of a sum), a negation of a literal that isn't negative, a sum that isn't grouped directly inside a sum, a rational not in lowest terms over a positive denominator, too few places, ragged matrices, crossed intervals and mismatched relation chains are problems. A parsed tree has none. Tests and development builds call `validate`.
_Avoid_: Error (nothing throws), issue (that's a parse result's)
