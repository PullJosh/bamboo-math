---
"@bamboo-math/input": patch
"@bamboo-math/input-react": patch
"@bamboo-math/input-svelte": patch
---

`/` takes a better numerator. It no longer takes a `∑`, `∫` or `lim` before it, it takes `[0,1]`, `{1,2}` and `|a+b|` whole, and it stops at an open `[`, `{` or `|` and at `∈`, `∪` and other operators. Your own operators and brackets work too, from the grammar piece that reads them. A bead type for a sign that applies to what's after it, such as `∏`, should say so with `defineBead`'s new `role: "operator"`. A `numeratorRule` is now given where the numerator starts by default as its third argument, so it can change one case and keep the rest.
