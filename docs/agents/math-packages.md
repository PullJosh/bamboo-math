# Math computation packages

Three related packages handle math computation. They are separate from `input`, which reaches them through parsing: parselets in `strands`, run by the `parse` core, turn user-entered contents into structs that these packages process (see `docs/adr/0001-one-parser-core-and-a-package-per-way-of-writing.md`). Work on those parselets builds structs too, so the experience log below applies to it.

- **structs**: shared data types for mathematical expressions, equations, and objects. Every other package speaks in these types.
- **compute**: functions that manipulate structs, in the direction of a CAS: simplifying, distributing, solving, and so on.
- **check**: functions for checking student-submitted answers. Returns detailed diagnostics, not just right/wrong, shaped so they drop easily into user-facing answer-checking interfaces. Covers equivalence of expressions and equations, solutions to equations, rounding rules, and answer-format rules (e.g. "your fraction must be simplified"). Delegates the actual math to `compute`; its own job is making common rules easy to declare and results easy to present.

Ergonomics are a primary goal for all three, and most of all for `check`, which application developers will call constantly. Prefer APIs that read clearly at the call site over ones that are merely complete.

## Structs are an experiment

Any representation of a mathematical object has tradeoffs, and we don't yet know which choices are right. Treat the designs in `structs` as provisional:

- Changing a struct is allowed and expected when experience shows a better design. Don't contort `compute` or `check` around an awkward struct just to avoid touching it; note the friction (below) and, if the fix is clear, propose or make the change.
- Over time the proven designs will settle and `structs` will become stable. Until the user says a struct is settled, don't treat any of it as a fixed foundation.

## Keep a structs experience log

Whenever you work with structs (writing `compute` or `check`, tests, or changing `structs` itself), record what you learned in [`docs/structs/experience-log.md`](../structs/experience-log.md). The log is how we will eventually choose between representations, so it must capture both pros and cons.

- Record concrete experiences: what you were trying to do, which struct(s) were involved, and what the representation made easy or hard. Name affordances it offered and ones it lacked.
- Note alternatives you considered or wished for, and why.
- Append; don't rewrite or delete others' entries. If a later change makes an entry obsolete, add a new entry saying so and referencing the old one.
- Write an entry whenever you notice something, not only when something goes wrong. "This was easy because…" is as valuable as a complaint.
