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

## Keep the examples current

`packages/structs/examples.md`, `packages/compute/examples.md` and `packages/graph/examples.md` hold each package's examples. The reference generator (`apps/docs/scripts/reference/examples.ts`) turns each one into Examples pages under `/reference/<package>/examples`: an index, and a page for each `##` section, named after it. Agents write and maintain them. They're read by newcomers, so write their prose as `reference-docs.md` describes. When you add an export, add or change behaviour, or change a struct, update the examples to match, in the same change.

- It's Markdown: `##` for a section (a page of its own, linked from the index), `###` for an example (a card on that page), and prose. Write math as `$…$` or `$$…$$`.
- Name the exports a section demonstrates in code in its intro (`` `solveSet` ``, or `` `constants.pi` `` for `constants`). Each one its examples also use gets a link to the section from its reference page, and a name the intro mentions only in passing, that no example uses, doesn't. Each package's reference page shows the sections as cards, under Examples.
- An example is its `###` heading, then optionally display math (`$$ … $$`) written by hand, then at most one code block, then prose: its note, a sentence or two on what the example shows. Show one thing per example. Two readings of the same thing (with and without a context, say) are two examples.
- A code block marked `ts run` is run with every export of the package, and of the math packages it depends on, in scope. Don't write imports: the card adds them. The block's last statement is the expression whose value is shown; keep it to one short line where you can, since the card captions itself with it. Declare `const input = …` to show the input before the result, and `const context = …` to write the result in that context. Mark a block `ts run throws` when it must throw.
- Return the value as the package gives it, not reshaped for the page: a struct is drawn as math, a list of objects as a table, a flat object as its fields, an image from `graphImage` as itself with its alt text, a short value as it is, and anything else as JSON. Structs are written as math with strands' `writeStrand` and `latex().write`. Where an example has math written by hand, a struct it returns isn't drawn again. Where strands has no writer for a part, the card shows `toDebugString`'s text and says so; that's a gap in strands, not something to fix in the example.
- The card for each example is `apps/docs/src/components/Example.tsx`, styled with Vocs's theme variables in `example.css` next to it.
- `pnpm --filter docs test` runs every block, and the docs build fails on any block that doesn't do what it says.
