# Structs

Shared data types for mathematical expressions, relations, sets, and objects, used by `compute` and `check`. The designs are an experiment and expected to change; see `docs/agents/math-packages.md`.

## Language

**Node**:
One plain, readonly, JSON-serializable value in a tree of math. Every struct is a node.
_Avoid_: Expression (an expression is one use of nodes), AST, term

**Structural**:
Stored exactly as it was built. `2/4` written as a division stays a division and `x + 0` keeps its `+ 0`; making a tree canonical is `compute`'s job. A single rational is the exception: its value is kept in lowest terms.
_Avoid_: Raw, unsimplified

**Style**:
Strictly typed information on a node about how it was written, such as a decimal's exact digits, parentheses around it, implicit multiplication, or a column vector. Style also guides output, so `compute` carries it through operations.
_Avoid_: Metadata, form, format, presentation

**Rational**:
An exact number, stored in lowest terms as integer strings. Decimals, fractions, percentages, and mixed numbers are all rationals with different styles.
_Avoid_: Fraction (a fraction is one style of rational), decimal

**Approximate number**:
A number known only to some significant digits, such as a numeric evaluation of π. Never treated as exact.
_Avoid_: Float, decimal

**Symbol**:
A name with no fixed meaning, optionally with a subscript. The node type is `SymbolNode`.
_Avoid_: Variable (a symbol is a variable only when a context says so), identifier

**Known constant**:
A name with a fixed meaning that no context can rebind: numbers like π, sets like ℝ, and built-in functions like sin.
_Avoid_: Builtin, reserved word

**Grouped**:
Written inside grouping brackets: parentheses, square brackets, or braces. Any kind of node can be grouped, as in `(x)`, `(-3)`, or `(sin x)²`; the brackets are style, so a grouped node equals the same node ungrouped. A tuple's brackets are its grouping: a point `(1, 2)` is a grouped tuple and the list `1, 2` an ungrouped one.
_Avoid_: Parenthesized (the brackets may be square or curly), wrapped

**Logarithm base**:
The optional second argument of a call of the known constant `log`: `log₂ x` is `log` called on `x` and `2`. With no second argument the base is 10.
_Avoid_: Subscript (that's how a base is written, not what it is)

**Operator**:
An operation applied by an `apply` node, identified by an id and described by an operator definition (arity, commutativity, and so on) in a registry. The definition says what the operator means, not how it's written: binding power and spelling belong to each way of writing math. The only spelling a definition carries is the optional `debugSymbol`, `debugNotation`, and `debugPrecedence`, used only by `toDebugString`; without them an operator prints as `id(args)`.
_Avoid_: Function (functions are called with `call`), op

**Relation**:
A chain such as `1 < x ≤ 3`. An equation is a relation with one `=`.
_Avoid_: Comparison, constraint

**Context**:
A separate value describing what the symbols in a tree mean: which are variables and over what domains, which have subscripts that are indices, which name functions, and which extra operators exist. Never stored in a tree.
_Avoid_: Scope (a scope is a parser's, in the parse context), environment

**Binder**:
A node that binds variables in part of its tree: a lambda binds its parameters and a set-builder binds its bindings. A symbol not bound by any binder is **free**.
_Avoid_: Scope (a scope is a parser's, in the parse context)

**Path**:
The property names and array indices leading from a root node to a node inside it, such as `["args", 1]`. How diagnostics will point at part of an answer.
_Avoid_: Location, address, span
