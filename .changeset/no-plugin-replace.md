---
"@bamboo-math/input": minor
---

`MathPlugin` no longer has a `replaces` field, and error messages and docs no longer mention `replace(…)`, `rename(…)` and `fallback(…)`, which the package doesn't export. To use your own plugin in place of one in `defaults()`, turn that one off and add yours: `[defaults({ fractions: false }), myFractions()]`. To have a key handler or run reader tried last, mark it with `fallback: true`.
