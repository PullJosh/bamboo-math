# Parse

The parser core: a Pratt parser built from small, replaceable parselets. It knows nothing about what it reads or what it builds, so the same core parses an input's beads into structs and a flat format's text into beads. It ships no parselets of its own.

## Language

**Source**:
What a parser reads: a strand of beads, or a run of text read as a list of characters.
_Avoid_: Input (an input is the thing on a page), tokens, stream

**Parselet**:
A definition that recognizes one pattern in a source, such as a fraction bead or `a + b`, and builds a result from it, or declines. Parselets have no names; a parser tries them in order and the first that doesn't decline wins.
_Avoid_: Rule, production, handler, grammar rule

**Leaf parselet**:
A parselet for something that stands on its own, such as a number, a letter, a bead with slots, or a pair of brackets and what's between them.
_Avoid_: Atom parselet, primary

**Prefix parselet**:
A parselet for something written before what it applies to, such as a negative sign.

**Infix parselet**:
A parselet for something written between two operands, such as `+` or `=`, which groups to the left or to the right when repeated.
_Avoid_: Binary parselet

**Postfix parselet**:
A parselet for something written after what it applies to, such as `!` or a superscript after its base.

**Juxtaposition parselet**:
A parselet for two things written side by side with nothing between them, such as `2x` or `f(x)`.
_Avoid_: Adjacency parselet, implicit operator

**Binding power**:
How tightly a parselet holds what's around it, as a number: higher binds tighter, and equal numbers tie. It belongs to a way of writing an operation, not to the operation: division binds differently as `/` than as a fraction bar.
_Avoid_: Precedence, priority, level

**Scope**:
A value a parselet sets for everything parsed inside it, which nothing outside it sees, such as how many absolute value bars are open. Scopes flow down into nested parsing, never back up, and into nested sources unless a scope says otherwise: open bars don't, because a bar pairs only with bars in its own source.
_Avoid_: Context (a context is what symbols mean, in structs), environment, state

**Operand end**:
A position a parselet gives `parseRight` as `end`: the operand it parses stops there as if the source ended, and so does all the parsing nested inside it. An integral parses its integrand up to its differential this way, so `∫ x² + 1 dx` holds `x² + 1`.
_Avoid_: Limit, stop, boundary

**Source range**:
The part of a source that one result was parsed from, or that a parselet gave to a node it built inside its result, such as the negation in `a − b`. For results built from beads, it's given in the positions a selection uses. A result written in brackets also has the range inside them, inside the innermost brackets of `((x))`.
_Avoid_: Span, location, tokens

**Source map**:
Where every part of a parse's result came from. The core records it as a tree of entries, one per source range, each holding the entries recorded while it was parsed; whoever knows what a result holds turns that into a range per path, so a node that appears twice, such as a shared constant, has a range at each.
_Avoid_: Range table, lookup by identity

**Pair**:
Two items of one source that a parselet says go together, such as an opening bracket and its closing one. It's about how a source is written, not what it means, so there are pairs where nothing parsed, as in `(1+)`, and no parselet sees another's.
_Avoid_: Match, group, node

**Issue**:
Something in a source that keeps it from parsing, such as an empty slot or an unmatched bracket, with its source range. A source with issues has no complete result.
_Avoid_: Error, diagnostic, problem

**Fragment**:
A piece of a source that did parse even though the whole didn't, with its source range.
_Avoid_: Partial result, partial tree

**Extension point**:
A place where the parser calls code an author supplies. Here that is the parselet, of each kind; the built-in parselets in other packages use the same extension point as anyone else's.
_Avoid_: Hook

**Extension API**:
Everything an extension point hands to an author's code or lets it call, including the types its signature names and the values it needs to work beside other parselets, such as binding powers. A built-in parselet reaches the parser only through it; anything else it uses is a private helper an author could write for themselves.
_Avoid_: Plugin API, internals, composition machinery
