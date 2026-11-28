# Key handlers and shorthands have no names or bead type declarations

- **Status:** Accepted; amended by ADR 0029, in which plugins have names and built-ins are removed by turning their plugin off, and by root ADR 0004, in which built-ins are public only as plugins
- **Date:** 2026-10-09
- **Amended:** 2026-10-19, key handlers and shorthands can describe themselves for the help screen (ADR 0022)

Key handlers and shorthands used to carry a `name`, unique in the input, and a `beadTypes` list declaring every bead type they might create. The names let an input author filter out a built-in, and the declarations let the config throw as it was built when, say, the `sqrt` shorthand was in an input without the radical. Both were noise in every definition, and the declarations were confusing: they looked like they configured something, but only fed a check. We dropped both.

An input author removes a built-in by reference, `defaultKeyHandlers.filter((h) => h !== slashFraction)`, so every built-in key handler is exported on its own. A shorthand keeps its `match` as it was written, so it's removed by that, `defaultShorthands.filter((s) => s.match !== "pi")`. The config throws if the same key handler or shorthand is listed twice.

A bead type the input doesn't have is caught where it appears instead: after every edit that changes the contents, `handleKeyPress` throws if any bead's type isn't in the config. A string or bead-list shorthand's replacement is known up front, so the config still checks it as it's built.

## Considered options

- **Keeping the declarations, but optional**: rejected because an optional check that only some definitions opt into protects little and still has to be explained.
- **Inferring bead types by running every key handler once**: rejected because a key handler's edit depends on the state and the key press, so no single run shows everything it can create.

## Consequences

- A key handler, or a shorthand that matches with a function, that creates a bead of a missing bead type throws when the user first triggers it, not when the config is built.
- Error messages name the bead type, and a shorthand by its match, rather than the definition that made the edit.
- Customizable built-ins are exported both as the built-in instance and as a function that makes one, such as `slashFraction` and `defineSlashFraction`, so the instance in `defaultKeyHandlers` can be filtered out by reference.

## Amendment (2026-10-19): describing themselves for the help screen

Key handlers and shorthands can carry an optional `help: { name, section? }`, which the help screen lists (ADR 0022). It describes them to the user, not to code: it needn't be unique, nothing filters or checks by it, and built-ins are still removed by reference or by `match`. Unlike the names dropped here, it is optional, and leaving it out only keeps a key handler or shorthand off the help screen.

## Amendment (2026-11-28): built-ins aren't removed by reference

Root ADR 0004 makes a built-in public only as its unit, here a plugin, never as its pieces. Built-in key handlers and shorthands are no longer exported one by one, so they can't be filtered out by reference or by `match`; an input author removes one through its plugin's options (`fractions({ slashKey: false })`), or turns the plugin off. The consequence above, exporting customizable built-ins as both an instance and a `define…` function, no longer holds: each plugin is one factory configured by its options. Key handlers and shorthands still have no names.
