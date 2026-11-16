# Later plugins win

- **Status:** Accepted
- **Date:** 2026-11-05
- **Amended by:** ADR 0031: parselets moved to grammar pieces, which follow the same rule

When plugins compete, the one later in the plugin list wins, for everything: overrides, replacement, and the first-match lists of key handlers, parselets and run readers. Within one plugin, the item it lists first wins, so a plugin orders its own pairs, such as `decimal` before `integer`, by writing them in that order. An item marked `fallback: true` is tried after every item that isn't, by the same rule; only catch-alls, such as typing a character and implicit product, need it. The help screen still lists shortcuts in plugin order: what's shown first and what wins are separate.

Overrides and replacement have to let the later plugin win. If first-match lists let the earlier one win, a plugin whose `/` key handler should beat the built-in one would have to come before `defaults()`, the opposite of every other rule, and an easy mistake to make. One rule everywhere means adding a plugin later in the list always means "this takes priority."

This is priority, not precedence. Binding power still decides how tightly operators bind, whatever order plugins are in; plugin order only decides which parselet wins when several could read the same input.

## Considered options

- **Numeric priorities**, or items naming what they come before or after: rejected because only a handful of built-in pairs depend on order, all but the catch-alls inside one plugin.
- **Earlier plugins win in first-match lists**, as the lists work today: rejected for the inconsistency above.
