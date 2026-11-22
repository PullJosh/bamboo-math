# Function names are declared once, in the structs Context

- **Status:** Accepted, not yet implemented (#178)
- **Date:** 2026-11-21

Which names are functions is decided in three places:

- the grammar's `names` piece: `functionNames`, such as `sin` or `lcm`, which take an argument without parentheses and decide how a run of letters splits into names
- the structs `Context`'s `functions`: symbols such as `f`, called only with parentheses
- `ConstantName` in structs: a union type with no runtime values, so strands keeps its list in step through `satisfies` and a test

The experience log noted all three, and an app that adds a function has to know which one to use.

So **every function name is declared once, in the structs `Context`**:

- `Context.functions` lists function declarations. Each one has a name and says whether parentheses are required (`f`, `g`) or optional (`sin`, `lcm`).
- The known constants' function names come from a runtime table in structs, from which `ConstantName` is derived, so no list is kept in step by hand.
- The grammar's `names` piece no longer takes `functions`. The name parselet, the input's run readers and the chunk keys read the function names from the `Context`.
- How a function is said stays the screen reader's (`spokenFunctions`), as in input ADR 0031.

## Considered options

- **Keep function names in the grammar** (input ADR 0031's amendment), because run readers and chunk keys need them: rejected because the input already holds the `Context` beside its config, so the readers can get it there. ADR 0031's own argument, that declared names belong to a question and not to an app, points the same way.
- **Merge the `Context`'s functions into the grammar**: rejected because the grammar is per app and the functions are per question.

## Consequences

- This supersedes the part of input ADR 0031's amendment that keeps the `names` piece's `functions` in the grammar, and 0031's consequence that adding a function name takes the grammar's `names` piece.
- Changing the `Context` can change how runs of letters split into names, and so chunking and reading. The input already re-parses when the `Context` changes.
- Not decided here: whether the `names` piece's multi-letter `symbols` (such as `cost`) should also move to the `Context`, as declared variables. It is the same argument, and it should be settled in the same piece of work.
