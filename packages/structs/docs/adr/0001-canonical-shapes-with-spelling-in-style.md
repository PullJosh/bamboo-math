# Structs are canonical in shape, with spelling in style

- **Status:** Accepted
- **Date:** 2026-11-21

Until now a struct was **structural**: stored exactly as it was built, with making it canonical left to `compute`. Style already recorded spelling within one operator (`÷` or a fraction bar, `×` or `·`, `0.50` or `½`), but a spelling could still change a node's shape. `a − b` was `subtract(a, b)` while `a + (−b)` was `add(a, negate(b))`, `−2` could be a negative rational or `negate(2)`, and `2x² − 7x + 3` was `add(subtract(…), 3)`.

The experience log shows that this cost more than anything else. Every reader of terms had to treat three spellings of minus alike, and every writer had to invent a rule for which one to use. Binary `subtract` nested inside n-ary `add` forced `compute` to invent the idea of a "whole sum", which was "the biggest source of bugs". Unary `±` and unary minus built different shapes. Compute read `grouped` to decide what counts as a term.

So **a spelling never changes a node's shape. It is only ever style.** Concretely:

- **Subtraction is a sum with a negated term.** `a − b` is `add(a, negate(b))`. In a sum, a negative term after the first prints as subtraction by default. `a + −b` is the same tree, with `afterPlus` style on the `negate` (see ADR 0002).
- **`±` is unary only.** `a ± b` is `add(a, plusMinus(b))`, the same shape as subtraction. Splitting the two values replaces `plusMinus(b)` with `b`, then with `negate(b)`.
- **A minus written directly on a positive number folds into the number.** `−2` is the rational −2, and `−½` is the rational −1/2 (by default printed with the minus outside the bar). `negate` never wraps a positive rational literal, but `−(−2)` stays `negate(−2)`, so `3 − −2` keeps both signs.
- **Builders flatten sums that aren't grouped.** `a + b − c` is one sum of three terms, whatever mix of `+` and `−` joins them. A grouped sum stays nested, and nothing but printers and source maps reads the difference: compute treats any sum inside a sum alike. Products flatten as they do today, only when written with the same multiplication sign, since that sign is the product's style.
- **`root` always has its index.** `√x` is `root(x, 2)` with the index unwritten (style). The unwritten 2 has no beads and takes its parent's source range, as it does today.
- **`divide` stays the one quotient node.** `x · y⁻¹` stays a product with a power. Compute can treat the two alike in a private rational-function view, as its polynomial view already treats terms.
- **Grouping is only ever read by printers and source maps.** A tuple's brackets become the tuple's own style (`brackets`), not its grouping, so grouping never changes what a node means.

## Considered options

- **Keep structs structural** and let compute normalize: rejected because of the log. Every consumer normalized separately, and the copies drifted (`root` and `power` domain logic, three ways of writing minus).
- **Three representations**: strands (what was typed), a syntax tree that keeps every spelling, and a separate meaning tree with a lowering step between them. Rejected because text already parses into beads (root ADR 0001), so strands are already the shared record of what was written. A syntax tree would mostly repeat strands, and the lowering step and its provenance map would be a second thing to keep right. Compute's private views (polynomials, and later rational functions) already serve as a working canonical form where it needs one.
- **Fold `divide` into `multiply` with negative powers**: rejected. `divide` maps directly onto a fraction bead and onto LaTeX, `x/y` would gain a `−1` exponent that no bead covers, and the log's complaint (`x · x⁻¹` not cancelling) is better solved inside compute.
- **Treat `ⁿ√a` as `a^(1/n)`**: rejected for now. For real numbers they differ: an odd root of a negative number is defined, but a power is defined only when its exponent is a rational with an odd denominator. (That goes by the exponent's exact value, not how it's written, so `1 ÷ 3` counts like `⅓`.) The duplicated domain logic should instead be shared inside compute.

## Consequences

- `equals(a − b, a + (−b))` holds. `check`'s form rules ("write it as a subtraction") read style, through `identical` or a style-aware comparison.
- Parsing `a + b − c` gives no node for `a + b`, so `nodeAround` can't answer with it. `−c` is a node (a `negate`) with its own range, which parse ADR 0003 makes possible.
- Builder names don't change: `subtract`, `plusMinus` with two arguments, and `sqrt` keep working and build the canonical shapes.
- The `Structural` entry in `packages/structs/CONTEXT.md` is replaced once this is implemented, and the `Grouped` entry loses the line about tuples.
- Compute loses its `subtract` handling, its "whole sum" walker, and its stripping of `grouped` in `cancel` and `differentiate`.
