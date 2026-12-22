# The numerator comes from the grammar and bead roles

- **Status:** Accepted
- **Date:** 2026-12-22

`/` takes what's before the caret into the numerator, back to the last operator. It found operators with a list of its own: 19 characters and `(`. Nothing kept the list in step with the rest of the input, so `/` after `∑ 1` took the `∑`, `[0,1]` was split at its comma, `|a+b|` at its plus, and `x∈A` was taken whole. A plugin author's operators and brackets could never be on it.

So `/` has no list. It asks the parts of the input that already know:

- **The grammar says what an operator is.** Any bead an infix parselet's `operator` test takes stops `/`, if the operator binds looser than operands side by side (`bindingPowers.implicitProduct`). A new operator in a grammar piece works with nothing else to declare, and one that binds tighter, as an author's `∘` may, is taken.
- **The parse says what a pair of brackets is** (ADR 0041). A pair before the caret is taken whole, and one around the caret stops `/`, as does a bracket the parse reports as `unmatchedBracket`, such as the `|` of `|x`. Both are reported while the rest doesn't parse.
- **A bead's role says the rest.** `defineBead` takes a `role`: `"operand"` (the default), `"operator"`, `"opening"` or `"closing"`. Sums, integrals and limits are operators, as an author's `∏` should be. A char's role comes from its spacing class (ADR 0036), so `∈`, `∪` and `⇒`, which the default grammar doesn't read, stop `/` too, and so does everything in an input with no grammar. Where the grammar reads the bead as an infix operator, it wins over the role.

A `numeratorRule` now gets where the numerator starts by default as its third argument, so an input author can change one case and keep the rest.

## Considered options

- **Taking the longest run that parses as a product**: rejected because it's wrong for exactly the math that's typed most. `∑ 1` is a complete sum, so `∑ 1/n` would come out as `(∑ 1)/n`. And while the user types, an integral with no differential yet, or `lim`, doesn't parse at all.
- **Working out from the parse that a bead applies to what's after it**: rejected for the same reason. It would hold only once the contents parse.
- **A list of stopping characters or bead types as an option of `fractions`**: rejected because each author would have to configure someone else's plugin for their own bead.
- **A required `role`**: rejected because nearly every bead type is an operand, and an author would write the default without thinking about it. For the built-in ones, a test lists every role, so a new bead type fails it until someone decides.

## Consequences

- An infix parselet that consumes its operator itself, with no `operator` test, isn't seen. Its bead needs a role.
- `∫ x dx` before `/` leaves the `∫`, so dividing a finished integral takes selecting it or putting it in brackets first.
- A function's name is an operand: `/` after `sin x` takes both.
- A role is about typing, not meaning, so it's a plugin's to give (ADR 0031).
