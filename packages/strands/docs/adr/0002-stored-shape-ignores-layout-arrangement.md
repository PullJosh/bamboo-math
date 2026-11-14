# A bead's stored shape ignores how its layout is arranged

- **Status:** Accepted
- **Date:** 2026-10-03

A bead's stored data depends only on its slot names, which slots are optional, and its slot arrays. It does not depend on whether the layout places them in rows, columns, or grids, so rearranging a layout never forces a migration of stored inputs. The number of slots in a slot array comes from the stored data itself, never from a property, so the two can't disagree.

## Considered options

- **Sizes as properties** (`rows`, `cols`): rejected because the property and the actual data can disagree, for example after concurrent edits or a bad import, and there is no right way to repair that.
