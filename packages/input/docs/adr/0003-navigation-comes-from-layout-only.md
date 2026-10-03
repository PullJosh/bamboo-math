# Keyboard navigation comes from the layout only

- **Status:** Accepted
- **Date:** 2026-10-03

A bead type author describes a bead type's slots only through its layout, and every keyboard navigation rule is derived from that layout by fixed rules. Bead type authors cannot override navigation. Choices about how navigation should feel, such as whether Left/Right moves through the slots of a column, belong to the input author and apply to every bead type in the input. This keeps navigation consistent across bead types from different authors and testable without knowing about any particular bead type.

## Consequences

- Some layouts will navigate imperfectly (long division, where the quotient sits over the dividend rather than the whole bead, is the known case). We accept this until a real bead type needs more, and will revisit then.
