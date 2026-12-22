# Graphing calculator

A graphing calculator in 1D, 2D and 3D, built on the `@bamboo-math/*` packages. It's one page, with a list of expressions beside a graph drawn with WebGPU.

## Math belongs in the packages

This app is UI: it wires inputs, layout and drawing to the packages, and the packages do the math (parsing, evaluating, solving, sampling curves). When a feature needs math that no package provides, stop and report back to the user: what you were building, which capability is missing, which package you expected it in, and why the existing API can't do it. The fix belongs in the package, not here.

## The scene is portable

`src/components/scene` draws the graph and is meant to be ported to Rust (with `wgpu`) for a handheld calculator. Keep it free of Svelte and the page: plain numbers, typed arrays and WGSL, with only `renderer.ts` touching the canvas.

## Development

`pnpm --filter graphing-calculator dev` serves it at http://localhost:5176. WebGPU needs localhost or HTTPS.

`src/components/shimmer.ts` has a copy in `apps/examples`. Change them together.
