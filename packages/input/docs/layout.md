# Layouts

A bead type's `layout` declares its slots and slot arrays and arranges them into rows and columns. Keyboard navigation is derived from it (see [#11](https://github.com/PullJosh/math-libraries/issues/11)). How the layout is arranged never changes a bead's stored shape (ADR 0002).

## Combinators

- **A slot name** (`"body"`): one required slot.
- **`optional(name)`**: one slot that may be present or absent. An absent slot is stored as `null`, so a bead always has every key its layout declares. `optional` wraps a single slot name, never a group.
- **`row(...children)`**, **`col(...children)`**: arrange children left to right, or top to bottom.
- **`rowArray(name, template)`**, **`colArray(name, template)`**: a slot array whose items each follow the template, arranged left to right or top to bottom.
- **`grid(name, template)`**: a rectangular slot array of items arranged in rows and columns. `grid("cells", "entry")` stores `{ entry: Strand }[][]`.

A bead type with no layout has no slots.

## Rules

- Slot and slot array names are unique within a layout. Names inside a slot array's template are scoped to each item, so they may repeat names outside it.
- `optional` cannot be the direct child of a slot array (`grid`, `rowArray`, `colArray`), but may appear deeper inside its template, as in `colArray("cases", row("expr", optional("cond")))`.
- Every item of a slot array is a record of its template's slots, even when the template is a single slot: `colArray("equations", "eq")` stores `{ eq: Strand }[]`.
- A slot array holds at least one item unless the bead type author sets `min: 0`. It has no maximum unless one is set. The number of items comes from the stored data, never from a property.
- Slot arrays cannot be nested inside another slot array's template.
- `defineBeadType` throws as soon as a layout breaks any of these rules. Where a combinator's parameter types can rule a mistake out cheaply (an `optional` or a slot array in the wrong place), it is also a type error; duplicate names are only caught at runtime.
- `BeadOf` infers a bead's full stored shape from its layout.
