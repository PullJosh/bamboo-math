# `createInput` falls back to the defaults

- **Status:** Superseded by ADR 0029, in which `createInput` with no plugins uses the `defaults` preset
- **Date:** 2026-10-11

`createInput` can be called with only an element or a selector. Its options are optional, and so are the config and renderers in them. Bead types, key handlers and shorthands left out of the config are `defaultBeadTypes`, `defaultKeyHandlers` and `defaultShorthands`, each on its own, and renderers left out are `defaultRenderers`. That way the simplest input is one call, `createInput("#math")`. This partly supersedes ADR 0010, for `createInput` only. `InputConfig` itself still requires all three lists, as do `handleKeyPress`, `defineInputConfig` and setting `config` on a mounted input. The fallback fills in a full config before anything else sees it.

## Consequences

- The danger ADR 0010 describes is back for `createInput`. A config that gives only its own bead types gets the default key handlers, so `/` can make a fraction its bead types don't include, and the input throws for a reason the input author never chose. An input author who leaves out one list should check it against the lists they give.
- A config that already has all three lists is used as the same object, not a copy. The framework adapters compare the config they were given to the mounted input's, and a copy would make them set it again and redraw for nothing.
- The framework adapters still require `config` and `renderers` as props.
