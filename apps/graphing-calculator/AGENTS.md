# Bamboo Calc

Bamboo Calc is a graphing calculator in 1D, 2D and 3D, built on the `@bamboo-math/*` packages. It's one page, with a list of expressions beside a graph drawn with WebGPU.

## Math belongs in the packages

This app is UI: it wires inputs, layout and drawing to the packages, and the packages do the math (parsing, evaluating, solving, sampling curves). When a feature needs math that no package provides, stop and report back to the user: what you were building, which capability is missing, which package you expected it in, and why the existing API can't do it. The fix belongs in the package, not here.

## Images

The camera button opens `ImageEditor.svelte`, which makes an image of the graph with `graphImage` from `@bamboo-math/graph`. The same images have addresses, such as `/v1/graph.png?eq=y=x^2`, served by `src/pages/v1` and documented in `docs/image-urls.md`. `src/image/url.ts` writes and reads them for both.

People keep these links in tests and web pages, so a link must always give the same image. Add parameters, but don't change what one means or its default, here or in `graphImage`. A test in `url.test.ts` holds one link still.

## The scene is portable

`src/components/scene` draws the graph and is meant to be ported to Rust (with `wgpu`) for a handheld calculator. Keep it free of Svelte and the page: plain numbers, typed arrays and WGSL, with only `renderer.ts` touching the canvas.

## Light and dark

The calculator is as the system is, or as the header's toggle says (`src/components/appearance.svelte.ts`). Write each color in the CSS as a `light-dark()` pair. What the graph draws takes its colors from `scene/theme.ts`, and `colors.ts` says how rows' colors look on dark. Images are always on white, in the rows' own colors.

## Development

`pnpm --filter graphing-calculator dev` serves it at http://localhost:5176. WebGPU needs localhost or HTTPS.

The page is static and the image addresses are a server. `pnpm --filter graphing-calculator build` makes a Node server, run with `preview`; on Vercel, which sets `VERCEL`, it makes a Vercel function.

## Tests

`pnpm --filter graphing-calculator test` runs them all. Tests beside the code in `src` run in Node: the camera, the shapes and the image addresses. (What rows mean is tested in `packages/graph`.) Those in `test` run in Chromium, with WebGPU in software (`vitest run --project 'page*'`), in groups that each get a browser of their own (`vitest.config.ts`).

A shader that doesn't compile leaves the graph black and throws nothing, and no other check notices, so run the browser tests after any change to `shaders.wgsl`. They look at the picture the page draws and fail on anything the GPU reports.

A test can't press Esc to release the mouse, since the browser handles that itself. Try it by hand.

Capturing the mouse (pointer lock) moves the computer's own cursor on a Mac, even from a headless browser, which disturbs whoever is using it. So a stand-in, `src/dev/pointer-lock.ts`, takes its place in tests run outside CI, and on the dev server in an automated browser or Claude's. Don't capture the mouse for real in a browser you drive, such as with `CI=1` or in the built page.

## Copies

`src/components/shimmer.ts` has a copy in `apps/examples`. Change them together.

`public/bamboo-logo.svg` is a copy of the one in `apps/docs/public`.
