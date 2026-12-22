---
"@bamboo-math/input": patch
"@bamboo-math/input-react": patch
"@bamboo-math/input-svelte": patch
---

Without a math font, sums and integrals have signs of the input's own instead of the text font's, so their limits sit well in any font. Both are drawn in one stroke, about as thick as the text's. A sum's limits are clear of its sign (`--bamboo-sum-gap`), a root's index stands above the hook of its sign, and rises past the bar only when it's too tall to fit, and a fraction's bar is a little closer to its numerator and denominator.

A root's sign now meets its bar exactly, with or without a math font. In Firefox, a math font's sign no longer lies over what's under a tall root. If you generate your own stylesheet with `math-font`, generate it again to get this.
