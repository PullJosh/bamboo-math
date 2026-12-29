# One parser core, and a package for each way of writing math

- **Status:** Accepted
- **Superseded in part by:** ADR 0003: bead types serialize themselves; the plaintext and latex packages don't write their own form back out
- **Amended by:** ADR 0006 (not built yet): the format packages write their own form back out after all, and are renamed
- **Amended by:** ADR 0005: grammar pieces write what they parse, so structs are written back out as beads by the strands grammar's own writers
- **Date:** 2026-10-31

Turning an input's beads into structs and turning plain text or LaTeX into beads are both done by one Pratt parser core, `@bamboo-math/parse`. It is generic over what it reads (beads, or text as a list of characters) and what it builds, and it ships no parselets. The parselets live with the way of writing math they read, in one package for each: `beads` (beads → structs), `plaintext` and `latex` (text → beads). Each of these packages will also write its own form back out. Text never parses straight to structs: it goes through beads, so one set of parselets decides what math means.

To make that work, the bead model (strands, beads, bead types, layouts, positions and the built-in bead types) moves out of `input` into `beads`. It already imported nothing from the editing code. `input` depends on `beads`, `parse` and `structs`, re-exports `beads` so app authors still import from one place, and may import `plaintext` and `latex` for defaults such as paste.

Building `plaintext` and `latex` at the same time as the core is deliberate: two text parsers and one bead parser stress-test the core from both sides.

## Considered options

- **The parser inside `input`**, beside flat formats: rejected because parsing saved strands (grading on a server, say) would then need the editing package, and text formats would have to depend on `input` while `input` wants to use them, a cycle.
- **Separate cores for text and beads**: rejected because the two differ only in where grouping comes from (slots or brackets) and in what they build, and one core means a parselet author learns one API.
- **The beads → structs parselets in their own package**: rejected for a sixth package that breaks the pattern of one package for each way of writing math.
- **Leave the bead model in `input`, and pass formats in from outside**: workable, but every caller would have to wire formats in by hand, and `input` could never default to one.

## Consequences

- Every bead type author's bead type and its parselets come from `beads`, without the editing machinery.
- `beads` depends on `structs` and `parse`, so it isn't a pure data package.
- Every built-in format is an ordinary package, just like a Typst package an input author might write.
- Binding power belongs to each of these packages, not to structs: the operator registry keeps only what an operator means. `toDebugString` keeps optional `debugSymbol`, `debugNotation` and `debugPrecedence` on operator definitions, and prints an operator without them as `id(args)`.
