# The input config has no implicit defaults

- **Status:** Accepted; superseded in part by ADR 0023, which lets `createInput` fall back to the defaults
- **Date:** 2026-10-09

An input's bead types, key handlers and shorthands are all required in its config. The package exports its built-ins as arrays (`defaultBeadTypes`, `defaultKeyHandlers`, `defaultShorthands`), and the input author spreads them in explicitly. If a missing field meant "use the defaults", passing just your own bead types would silently drop the built-in fraction. The built-in `/` key handler would still be present and still create fractions, and the config would then throw for a reason the input author never chose. With every field required, the config always lists everything in the input, and built-ins have no advantage over the input author's own definitions.

## Consequences

- Even the simplest input's config names three arrays.
- Adding a built-in to a default array changes every input that spreads it in. That's intended, and an input author who wants a fixed set lists the definitions one by one.

## Amendment (2026-10-31): parselets are the exception

The config's `parselets` list is optional, and leaving it out means the contents are never parsed, not that `defaultParselets` are used (#150, #154). It's a deliberate exception, like leaving `reading` out of the input context: an input that parses nothing behaves exactly as it did before parsing existed, so leaving the list out can't silently drop a built-in that something else relies on. Spread in `defaultParselets` to parse with the built-ins.
