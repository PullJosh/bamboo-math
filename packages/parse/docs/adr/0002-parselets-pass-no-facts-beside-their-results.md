# Parselets pass no facts beside their results

- **Status:** Accepted
- **Date:** 2026-10-31

caret-js tagged its nodes for five jobs: the tokens a node came from, style, category, facts passed between parselets, and rules for opting in from outside. There are no tags here, and no other channel beside a parselet's result:

- **Source ranges** are recorded by the core for every result. Parselets never record them.
- **Style and category** are the result's own: a struct's `kind` and `style`.
- **How something was written** goes into style. The one fact parselets needed from each other, whether something was in brackets (for `f(x)`, `-(2)` and `(2)(3)`), becomes `grouped` style on every struct kind, not only on `apply`.
- **Temporary state** stays inside one parselet. For `sin²x`, one parselet consumes the name, the script and the argument, so nothing has to carry "waiting for an argument".
- **State an enclosing parselet sets flows down, never up**, as a scope. Absolute value bars need it: `|` both opens and closes, so the bar parselet sets a scope counting the open bars for what it parses inside. A `|` met where an operand was just completed, while a bar is open, declines, and control returns to the enclosing bar parselet, which takes it as its closer. The reader also says whether a parselet is starting an operand written right after another, which is how the bar parselet tells `|a|b` (closing) from `|x − |y` (opening).
- **Customizing a built-in parselet** is done with default + define: an input author swaps in a configured built-in, such as one made with `defineImplicitMultiplication({ … })`, rather than tagging nodes. Every place a notation is ambiguous (`1/2x`, `xy`, how far `sin` reaches) gets a sensible default, and an option where one is worth having.

## Considered options

- **A fixed set of facts the core attaches to every result**: rejected because the core knows nothing about meaning, so its list would be a guess that custom parselets couldn't add to.
- **Wrapper results chosen by whoever defines the parselets** (`{ node, grouped }`): rejected because every parselet would work through wrappers, and an open set is tags again.
- **Reading the source** (`isBracketed(right)` looking at the beads): rejected because it ties parselets to spelling, not meaning. A custom bracket bead type would break it.
- **Placeholder values** removed by a final pass: rejected because every parselet would have to look through them, and they leak.
- **Finding a closing bar by scanning ahead**, then parsing only what's between: rejected because deciding at each `|` whether an operand is expected means knowing which beads are operators before parsing them, a second copy of the grammar that breaks as soon as someone adds an infix parselet.

## Amendment: a bar looks ahead only at bars

- **Date:** 2026-11-01

With only the rule above, `|2|x||` is |2|·x and two unpaired bars, though |2·|x|| is the obvious reading. So a `|` the rule would close opens instead when closing would leave the bars after it in the strand no way to pair and opening would not. Pairing looks only at the bars ahead and whether anything is between them (two bars with nothing between them can't be a pair), never at what that is, so it needs no second copy of the grammar, and it can't say a reading fails that parsing would accept.

It's local to the bar parselet. Backtracking in the core would have fixed the same inputs, but at the cost of a new idea for every parselet author, before a second notation needs it. Like backtracking, it lets a later bar change how an earlier one reads: `|2|x|` reads its second bar as closing, and typing `|` after it makes it open. When both readings pair every bar, as in `|3|x|−1|`, the rule decides.

Bars pair only within their own strand, so the scope counting open bars doesn't reach nested sources: a scope can say so with `reachesNestedSources: false`. Without that, a bar open around a fraction made a `|` after an operand in its numerator close, and `|2|x|` there failed.

## Amendment: pairs, which no parselet sees

- **Date:** 2026-12-22

A parselet can also report which items of the source go together (ADR 0004). That isn't a channel between parselets: only the caller of `parse` gets them.

## Consequences

- Structs change: `grouped` moves from `ApplyStyle` to every node kind, and `compute` keeps getting style that sometimes carries meaning, as the experience log already notes.
- A parenthesized `x` is a new object, so `x` and `(x)` get separate source ranges.
- A parselet that needs a fact nobody keeps has to be one parselet, or the fact has to earn a place in style.
