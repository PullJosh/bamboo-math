# An input is made of plugins

- **Status:** Accepted
- **Date:** 2026-11-05
- **Superseded in part by:** ADR 0031: parselets are no longer in plugins, and `defaultParselets` is gone; what the contents mean comes from a grammar
- **Amended:** 2026-11-06, a missing stylesheet isn't warned about, and a preset's options take `true` to keep a plugin; 2026-12-30, `replace` and `rename` are gone

Everything in an input comes from plugins, the built-in features included. A plugin bundles everything one feature needs: bead types, defined with `defineBead` together with how they're drawn (`render`) and read aloud (`read`), and any shorthands, key handlers, parselets and run readers. A plugin is made by a factory, `definePlugin(name, makeFn)`, and is always used as a call with at most one options object, such as `matrices({ maxSize: [6, 6] })`. A preset, `definePreset(name, [factories])`, is a plugin made of other plugins in the order it lists them, and its options are generated from them: `false` turns one off, `true` keeps it as leaving it out does, and an object configures it, as in `defaults({ greek: false, fractions: { slashKey: false } })`. The input author passes `createInput(el, { plugins, overrides })`, and `resolvePlugins(plugins, overrides)` combines them into the one `InputConfig` that `handleKeyPress` and the rest of the core take.

We did this because one bead type took four registrations in four shapes (bead types, renderers, readers, shorthands), a third-party bead type couldn't be installed in one step, and each new concern, such as parselets, silently left every published bead type incomplete. With plugins, a feature is written, published, installed, configured and removed as one unit, and the input author still changes any single piece through options, overrides or replacement.

## Rules

- **Plugin names** are required and unique across the whole input, presets included, so `replace` and `requires` reach plugins at any depth. A duplicate is an error, fixed where the plugin is used with `replace(plugin, target = plugin.name)`, which takes over the target's name and position and throws if there's no earlier plugin by that name, or `rename(plugin, name)`. Plugin names have no namespacing convention, since a collision can always be fixed at the call site.
- **Bead type names** are stored in contents, so they can't be renamed at the call site and must be unique for good. Bare names are for built-ins; third-party bead types use `scope/name`, such as `acme/star`, by convention. Two bead types with one name in an input is an error.
- **Overrides** replace a bead type's whole `render` or `read`, and leave everything else about it alone; spreading the original changes part of it. They come from `createInput`'s `overrides`, whose keys TypeScript infers from the plugin list, and from plugins' own `overrides`, typed with `satisfies Overrides<…>`. The input author's apply last. An override for a bead type the input doesn't have is an error. Plugin options configure behavior, never `render` or `read`, so there's one way to change each.
- **`requires`** names other plugins. A missing one is an error that says what to add; it is never added automatically, since it would come with options nobody chose.
- **Presets** are the only plugins that contain plugins, and contribute nothing of their own.
- **A list that's passed is the whole list.** `createInput` with no `plugins` uses `[defaults()]`, but `[star()]` is only a star.
- **CSS** stays out of plugins: a plugin package ships a stylesheet the input author imports. Class names take their bead type's namespace (`acme-star-…`); built-ins keep `math-`.
- `defineBead` lives in `input`'s core entry point, with the bead renderer helpers moved there from `/dom`; `render` and `read` are both required. A bead definition is a bead type, so `beads` accepts it anywhere. A server that parses a third-party bead type imports its plugin, and so `input`'s core; `beads` keeps `defineBeadType` and `defaultParselets` for servers that need only the built-ins.

## Considered options

- **Keeping a record or list per concern** and spreading in defaults: rejected for the scattering and fragility above.
- **Plugins identified by their factory**, so names needn't be unique: rejected because two installed copies of a package would stop matching, and because unique names with an explicit `replace` or `rename` at the call site make every duplicate's intent visible.
- **Overrides only through a reference, `override(fractionBead, …)`**, or through a global registry of bead type names declared with `declare module`: rejected because inferring the keys from the plugin list gives autocomplete with neither.
- **A preset defined by an object of factories**, ordered by its keys: rejected because a preset's order shouldn't depend on property order a reader can't see.
- **A `without` helper** to remove plugins from a preset: unnecessary, since every preset's options can turn off each of its plugins.
- **CSS in the plugin object**, or imported as a side effect of the plugin's module: rejected because it ties plugins to bundlers and breaks outside the browser.

## Consequences

- This supersedes ADRs 0010, 0023 and 0028: the defaults are a preset, and leaving a plugin out removes everything it brought, so the `/` key handler can't outlive the fraction bead type. It supersedes ADR 0016 and the part of ADR 0012 that passes bead renderers beside the config: both now come with the bead type, from `defineBead`, and change through overrides. Bead renderers and bead readers still return plain data. It amends ADR 0011: key handlers and shorthands still have no names, but plugins do, and built-ins are removed by turning their plugin off rather than by reference.
- `defaultBeadTypes`, `defaultKeyHandlers`, `defaultShorthands`, `defaultRenderers`, `defaultReaders`, `defaultRunReaders`, `defineInputConfig`, `defineRenderer` and `defineReader` go, as do `createInput`'s `renderers`, `readers` and `runReaders` options and setters. The built-in pieces stay exported for plugin authors to build on, with the fraction bead type renamed `fractionBead` beside the `fractions` plugin.
- The built-ins split into `typing`, `editing`, `screenReader`, `numbers` (mixed numbers included), `letters`, `greek`, `symbols`, `operators`, `brackets`, `fractions`, `scripts`, `radicals`, `matrices`, `systems`, `piecewise`, `sums`, `integrals` and `limits`, in the `defaults` preset. A piece that touches two features lives in the plugin that would be meaningless without it.
- The framework adapters take `plugins` and `overrides` props and still notice changes by identity. A plugin list written inline in a React component is rebuilt every render, so it belongs outside the component, and the adapter warns in development when the list changes identity while its plugin names stay the same.
- A plugin factory whose return type is annotated as a plain `MathPlugin`, or a list built at runtime, loses the inferred bead type names, and its overrides fall back to untyped beads.
- Help sections and user preferences aren't part of plugins yet.

## Amendment (2026-11-06): no warning for a missing stylesheet

The input doesn't warn when a plugin's stylesheet isn't loaded. Detecting one took a custom property for each plugin to name and its stylesheet to set, which plugin authors had to invent and keep in step by hand, for a warning only developers see. An unstyled bead type shows itself on the page as plainly as a warning would, so the plugin API is simpler without it.

Considered: deriving the property from the plugin's name, so a plugin only says it has a stylesheet; checking each drawn bead type for a non-inheriting property set by a rule on its `[data-bead]`; and checking a bead's computed styles with and without its classes. All of these keep a contract between a plugin and its CSS, and the last guesses and warns wrongly. Like any check of computed styles, each would also warn under jsdom, which doesn't apply stylesheets.

## Amendment (2026-11-14): `letters` is `names`

The `letters` plugin is renamed `names`, and `LettersOptions` is `NamesOptions`. Typing letters never needed it; what it brings is the known names in a run of letters (function names, constants and declared multi-letter symbols), parsed and read aloud as what they name, with every other letter a symbol. `symbols` was considered and rejected: that name belongs to the plugin for `∞`, `≤` and the like, and most of what this plugin finds are constants and functions, not structs `symbol`s.

## Amendment (2026-11-14): the `names` plugin's options, and `∞`

The `names` plugin takes `functions` (each typed name with how it's said), `symbols` and `constants`, with no `Names` suffix inside a plugin already called `names`. It gives the same names to the name parselet and its run reader, and that reader is no longer exported: `defineFunctionNames` and `defaultFunctionNameReader` are gone, an exception to keeping the built-in pieces exported, because a function-name reader made apart from the parselet let an input read `sinh` as "hyperbolic sine" while parsing it as sin(h·x). `defaultFunctionNames` is `defaultFunctions`.

`∞` is parsed by the name parselet, beside `π`, and `infinityParselet` is gone. The `symbols` plugin brings only shorthands: whether a character parses doesn't depend on the plugin that gives a shortcut for typing it, as `π` already didn't depend on `greek`.

## Amendment (2026-11-27): the built-in bead definitions are no longer exported

The built-in bead definitions (`charBead`, `fractionBead`, `subsupBead`, `radicalBead`, `matrixBead`, `sumBead`, `integralBead`, `limitBead`, `systemBead` and `piecewiseBead`) are no longer exported. No code outside the input used them, and building contents takes the plain bead types from strands, re-exported by the input: `bead(fraction, …)` makes the same bead as `bead(fractionBead, …)`. The plugins that bring them (`fractions`, `scripts`, …) stay exported, and the built-in plugins are still made with the package's public exports only.

## Amendment (2026-12-30): no `replace` or `rename`

`replace`, `rename` and `MathPlugin.replaces` are removed, as they were for grammar pieces (ADR 0031, amended 2026-11-28). Nothing exported the two functions any more, though error messages and doc comments still named them. To use your own plugin in place of a preset's, leave the preset's out with `false` in its options and add yours: `[defaults({ fractions: false }), myFractions()]`. Yours can keep the built-in's name, so other plugins' `requires` still find it. Its place is where you list it, so after `defaults()` its key handlers are tried before the built-in ones. Plugin names are still unique, and a duplicate is still an error.
