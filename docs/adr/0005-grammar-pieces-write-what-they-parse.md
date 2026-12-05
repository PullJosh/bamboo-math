# Grammar pieces write what they parse

- **Status:** Accepted
- **Date:** 2026-12-05
- **Amends:** ADR 0001's "each of these packages will also write its own form back out", for structs → beads (ADR 0003 already settled beads → text)

Apps need to show structs as math: a CAS result, a key point's coordinates, a hint. The way to show math is beads, which an input draws and which `serializeLatex` and `serializePlainText` turn into text. So structs have to be written back out as beads. Strands had one function for it, `writeStrand(node)`, wired to the default grammar. A grammar piece of an app's own could read new syntax into structs but had no say in how those structs were written, and the function returned nothing at all if any part was something it didn't know.

Writing becomes the mirror of parsing. **Each grammar piece carries writers beside its parselets**, and `writeStrand` runs them as `parseStructs` runs parselets:

| Parsing                                              | Writing                                       |
| ---------------------------------------------------- | --------------------------------------------- |
| `parseStructs(strand, grammar.parselets, context)`   | `writeStrand(node, grammar.writers, context)` |
| `StructsParselet`                                    | `StructsWriter`                               |
| `grammar.parselets`                                  | `grammar.writers`                             |
| `StructsParseResult` `{ result, issues, fragments }` | `StrandWriteResult` `{ result, issues }`      |
| `StructsIssue`                                       | `StrandWriteIssue`                            |

## Rules

- **A piece writes what it parses.** The writer for a construct lives beside its parselet, in `src/syntax/<construct>/`, with a round-trip table: the strand a person types, the struct it parses to, and the strand written back. Writing then parsing gives back an equal node in the ordinary cases. That's a soft rule, not a guarantee: parselets are customizable, and a writer may choose a spelling that reads back equal rather than identical, or log a construct no parselet reads yet.
- **Writers are tried in the grammar's priority order**, as parselets are: a later piece's first. The first writer that returns a strand writes the node. A writer declines, by returning `undefined`, any node it doesn't write, including one whose `style` asks for a spelling another writer gives.
- **`style` is honoured.** A node is written as its style records, where that reads back, and in the default spelling where style says nothing.
- **The core brackets; writers never do.** A writer declares how tightly what it writes binds, on the `bindingPowers` scale, and asks for each child inline at a minimum binding power, or as a slot's whole contents. The core writes a node's `style.grouped` brackets exactly as recorded, then adds parentheses only where the node binds looser than its place needs and no recorded bracket already holds it. Curly brackets around a group or tuple are written as parentheses, since braces read back as a set.
- **Partial results.** A part no writer writes is written as nothing, and the result carries an issue with its path and node, so an app shows the rest and an author can see which writer is missing.
- **Writers are extension API** (ADR 0004): a writer of an app's own is built from strands' entry alone, and the built-in writers are private pieces of their grammar pieces, never exported on their own.

## Considered options

- **One built-in writer with options** (`writeStrand(node, { names })`): rejected; syntax an app adds with a grammar piece could be read but never written.
- **LaTeX written straight from structs**: rejected; it's a second account of how math is written, which no parselet shares, and its result can't be set as an input's value. LaTeX comes from the beads, by their serializers.
- **A generic writing core in `parse`**, mirroring its generic parsing core: rejected; structs → beads is the only writing anyone needs, since text comes from the beads, so a generic core would have one user.
- **Each writer bracketing its own children**: rejected; a third-party writer would need to know every other piece's precedence, and writers would drift from parselets.
- **A strict round-trip guarantee**: rejected; with customizable parselets it can't be promised in general, and it would forbid a writer from choosing a clearer spelling that reads back equal.
- **All or nothing** (`Strand | undefined`, as before): rejected; one unknown part hid an otherwise written result.

## Consequences

- A grammar piece that adds syntax should add a writer for the structs it makes, or its structs come back as issues.
- Binding powers now serve both directions, so a piece placing a level between two built-in ones places it for writing too.
- Every writer has to decline what it doesn't write precisely, since a writer earlier in the priority order that claims too much hides the right one.
