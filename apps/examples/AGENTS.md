## Purpose

Every example app here exists for two reasons:

1. To demonstrate what the packages can do.
2. To discover problems with the packages, so they can be improved.

## Playgrounds are faithful

The playgrounds (`/canvas`, `/pipeline`, and any tool like them) exist for one reason: to help people understand the packages' APIs, as documentation does, but interactively. The maintainer learns the packages from them, so a playground that misrepresents an API teaches the wrong thing. That failure sinks the project.

So everything a playground exposes is _faithful_: a one-to-one picture of the packages' real exported surface and behaviour.

- **Code is real code.** Every name in scope in an editor, every call shown on a box, and every line of generated code is an actual package export, called as the packages call it. Pasted outside the playground, with the package imports, it runs and does the same thing.
- **Labels use the packages' words.** Field names, kinds, bead types, operators and option names appear as the packages spell them. A visual shorthand (a sign for an operator, a field name left unwritten) is fine only where the real value is one hover or click away and nothing shown contradicts it.
- **Results are the packages' results.** A preview shows what the package returned, not a cleaned-up or re-derived version, and notes describe the result in the package's terms (an issue range counts tokens when the source is tokens).
- **Leaving things out is fine; changing them is not.** A playground can show only part of an API to stay clear and focused. It never adds a convenience the packages lack, hides that something is app-made, or reshapes a value.

When a playground needs something the packages don't offer (a helper, a list, a printer), that gap is a finding: report it, as with missing math below, and leave it out of the playground until the package has it.

## Math belongs in the packages

Write as little math code as possible. Example apps are UI code: they wire inputs, layout, and drawing to the packages, and the packages do the math (parsing, evaluating, simplifying, checking). When a feature needs math that no package provides, stop and report back to the user: what you were building, which capability is missing, which package you expected it in, and why the existing API can't do it. That gap is a finding, and the fix belongs in the package, not in the app.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
