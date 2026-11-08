## Purpose

Every example app here exists for two reasons:

1. To demonstrate what the packages can do.
2. To discover problems with the packages, so they can be improved.

So write as little math code as possible. Example apps are UI code: they wire inputs, layout, and drawing to the packages, and the packages do the math (parsing, evaluating, simplifying, checking). When a feature needs math that no package provides, stop and report back to the user: what you were building, which capability is missing, which package you expected it in, and why the existing API can't do it. That gap is a finding, and the fix belongs in the package, not in the app.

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
