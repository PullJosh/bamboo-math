# What the contents mean comes from a grammar, not from plugins

- **Status:** Accepted
- **Superseded in part by:** root ADR 0002: function names are declared in the structs `Context`, not in the `names` piece; the run readers and the chunk keys read them there
- **Date:** 2026-11-16

Plugins describe the input's contents as structure: which bead types there are, how they're typed, drawn and read aloud, and how the user moves through and edits them. What the contents mean as math comes from a **grammar**, which the input is given beside its plugins: `createInput(el, { plugins, grammar })`. A grammar is made of **grammar pieces** from `@bamboo-math/strands`, such as `numbersGrammar()` or `namesGrammar({ symbols: ["cost"] })`, and `defaultGrammar()` is a preset of all the built-in ones. `resolveGrammar(pieces)` combines them into a `Grammar`: the parselets, in the order they're tried, the names they find in runs of letters, and the bead types they claim. A server parses with the same object, `parseStructs(strand, grammar.parselets, context)`, without importing the input.

Before this, plugins brought parselets, and the input combined them into its parser. That made one install bring everything a feature needed, but:

- The meaning of the contents is used apart from the input, by servers, answer checking and beads read from LaTeX. A server had to import the input's plugins, or the hand-kept `defaultParselets`, a second copy of the default grammar that a test kept in step with `defaults()`.
- Meaning changes on another schedule from editing: declared symbols and functions belong to a question, not to an app. Changing them rebuilt the whole plugin list.
- `operators` and `brackets` were plugins with nothing but parselets, among plugins that are features of editing, and turning one off to drop its typing behavior would have dropped parsing too.

## Rules

- **Plugins may use the meaning but never define it.** `PluginContents` has no `parselets`. The chunk keys and run readers read the input's grammar; nothing in a plugin decides what anything means.
- **Grammar pieces combine as plugins do**, with the composition code they now share in `@bamboo-math/parse`: unique names, presets whose options turn pieces off (`defaultGrammar({ brackets: false })`) or configure them, `replace` and `rename`, and later pieces win (ADR 0030), with `fallback` for catch-alls.
- **A bead type a grammar gives no meaning is `unsupported`.** A piece claims the bead types its parselets read (`beadTypes: ["fraction"]`). `resolveGrammar` adds a last catch-all that declines any bead of an unclaimed type, other than a char, as `unsupported`, so a plugin's `acme/star` in a grammar without a piece for it is reported where it is, never silently ignored. The catch-all covers only unclaimed types: a claimed bead that doesn't parse, such as a script with an empty superscript, keeps its own issue. This replaces the `unsupportedBeadParselet` that `sums`, `integrals`, `limits` and `piecewiseFunctions` each brought.
- **Run readers find names with the grammar's names.** The name reader in the `screenReader` plugin finds names in a run of letters with `longestNameAt` and the grammar's `names`, exactly as the name parselet does, so a name is read and moved past as it's parsed. How a function is said is the screen reader's (`screenReader({ spokenFunctions })`): a spoken form for a name the grammar doesn't parse as a function is never said. The number, mixed-number and negative-sign readers keep their character rules. All of them moved from the `numbers` and `names` plugins to `screenReader`.
- **An input with no grammar uses `defaultGrammar()`**, as one with no plugins uses `defaults()`. `grammar: null` parses nothing, and then the name reader reads no names. The grammar can be set later (`input.grammar = …`), and the framework adapters take a `grammar` prop compared by identity.
- The grammar lives on the `InputConfig` (`config.grammar`), beside what the plugins combine into, so reading and chunk finding get it with the rest of the config. The structs `Context` stays beside the config, as a per-question value.

## Considered options

- **Keeping parselets in plugins**, extracting them for servers (`grammarOf(plugins)`) and deleting `defaultParselets`: rejected, because a server would still describe an editor to parse, grammar-only plugins would stay among editing features, and speech would agree with parsing only while every plugin author remembered to share options.
- **Speech read from the parse result**, with run readers replaced by what the parse consumed: rejected for now. While the user types, the contents usually don't parse (`sin` before its argument, `sin(x` before the `)`, a lone `−`), and reading then fell back to single letters, with the chunk keys taking one letter at a time. Finding names from the grammar's names keeps the agreement that matters, through one shared `longestNameAt` and one list, and works on incomplete contents.
- **Checking at creation that every bead type has a parselet**: unnecessary, since an unclaimed bead is reported as `unsupported` where it is.

## Consequences

- This supersedes the parts of ADR 0029 that put parselets in plugins and that keep `defaultParselets` for servers, and ADR 0030's mention of parselets among plugins' first-match lists; the same rule now orders grammar pieces.
- Removed: `PluginContents.parselets`, `InputConfig.parselets`, `defaultParselets`, `unsupportedBeadParselet`, the `numbers`, `names`, `operators` and `brackets` plugins, `NamesOptions`, `BracketsOptions` and `defaultFunctions`. `replace`, `rename`, `PresetOptions`, `WithFallback` and `didYouMean` come from `@bamboo-math/parse`, re-exported by strands and the input.
- Added: `defineGrammarPiece`, `defineGrammarPreset`, `resolveGrammar`, `defaultGrammar` and the built-in pieces in strands; `defineUnclaimedBeadParselet`; `screenReader({ spokenFunctions })`, `defaultSpokenFunctions`, `defineNameReader` and `defaultNameReader` in the input; `chunkBoundary` takes a config instead of a list of run readers.
- Adding a function name now takes two places: the grammar's `names` piece, so it parses, and the screen reader's `spokenFunctions`, if it's said differently from how it's typed.

## Amendment (2026-11-16): letter constants are the context's

The `names` piece no longer takes `constants`. Whether `e` and `i` are constants is what a single letter means, not how letters group into names, so it moved to the structs `Context` as `constants` (by default `["e", "i"]`), beside `variables` and `functions`; a letter the context declares as a variable or function is never a constant (`isLetterConstant`). It changes from question to question with the rest of the context, without rebuilding the grammar. How letters group into names, the `names` piece's `functions` and `symbols`, stays in the grammar, since run readers and the chunk keys need it.

## Amendment (2026-11-27): `didYouMean` is no longer re-exported

`didYouMean` comes from `@bamboo-math/parse` only; strands, and so the input, no longer re-export it. Nobody imported it through them. `replace`, `rename`, `PresetOptions` and `WithFallback` are still re-exported. strands' `defineUnsupportedBeadParselet`, left over from before the catch-all above, is removed: `defineUnclaimedBeadParselet` is the only parselet that makes a bead `unsupported`.

## Amendment (2026-11-28): no shared composition code, and no `replace` for grammar pieces

Under root ADR 0004, `@bamboo-math/parse` no longer exports the composition code or `didYouMean`: parse's only extension point is the parselet. Strands and the input each keep a private copy. Grammar pieces lose `replace` and `rename`, and `GrammarPiece` loses `replaces`; to use your own piece in place of a built-in one, leave the built-in out of its preset with `false` and add yours (`defaultGrammar({ names: false }), myNames()`). Strands no longer exports `replace`, `rename`, `PresetOptions` or `WithFallback`. Pieces still combine by the other rules above: unique names, presets, and later pieces win.

## Amendment (2026-12-22): the mixed-number reader asks the grammar

`numbersGrammar({ mixedNumbers: false })` reads 3½ as a product. The mixed-number reader still finds digits before a fraction of digits by its character rules, but then parses just those beads with the grammar, and leaves them to the other readers if they're something other than one number. So the option is set once, in the grammar, and speech and the chunk keys follow it.
