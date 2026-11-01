# Beads are plain data

- **Status:** Accepted
- **Date:** 2026-10-03

## Context

A bead could hold a direct reference to its bead type object, which would give it a direct link to its definition and let TypeScript check its properties against that bead type's schema. But we want to keep the door open to building on a CRDT later and to reimplementing this library in other programming languages. Both of those need the contents of an input to be data that any runtime can store, send, and reconstruct.

## Decision

Strands, beads, and slots are plain, JSON-serializable data. A bead refers to its bead type by name (`type: "char"`), never by reference. A bead type's properties must also be JSON-serializable, even though the type system does not enforce this yet.

## Consequences

- Getting from a bead to its bead type needs a lookup by name.
- TypeScript can't infer a bead's properties from the bead itself; helper types such as `BeadOf<typeof char>` fill that gap.
- A properties schema whose output isn't plain data (a `Date`, a `Map`, a class instance) breaks the model without a type error.
