---
"@bamboo-math/input": patch
"@bamboo-math/input-react": patch
"@bamboo-math/input-svelte": patch
---

Add static math, for math that's only shown: `renderStatic(strand)` draws it as an input draws it, as an HTML string, with no DOM, so it renders on the server and needs no JavaScript on the page. `<MathStatic value={strand} />` does the same in React and Svelte. It takes an input's `plugins`, `grammar`, `overrides`, `structsContext` and `font`, uses the same stylesheets, takes the size and color of the text around it, reads to screen readers as an input does, and copies as plain text.
