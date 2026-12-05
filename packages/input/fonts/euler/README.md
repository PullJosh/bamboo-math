# Euler Math

The math font behind `@math-libraries/input/fonts/euler.css`, shipped as its authors publish it (see `packages/input/docs/adding-a-font.md`).

- **Source:** CTAN, https://ctan.org/pkg/euler-math (maintained by Daniel Flipo), version 0.77, its latest. The font is the package's own `Euler-Math.otf`. The package publishes no separate licence file: its `README.md` says the font is under the SIL Open Font License 1.1.
- **Version:** `Version 0.77`, as the OTF's `name` table gives it.
- **Files** (SHA-256):
  - `Euler-Math.otf`, which the stylesheet loads and the generator reads, byte for byte as published: `c7eefad6f80150033c980b37e7472aa719c6d62a1001cb431fa576bd21b6c8c2`. The package has no WOFF2, so the stylesheet loads the OTF.
  - `OFL.txt`, written here: the three copyright lines of the font's `name` table, exactly as it gives them, above the SIL Open Font License 1.1's full text: `0c7cf30eb722c47319770f6fb878eb0ed5ee96ed91fdc65d09f276a5c8c77d7e`.
- **Licence:** SIL Open Font License 1.1 (`OFL-1.1`), in `OFL.txt`.
- **Reserved Font Name:** none; neither the font nor the package's `README.md` declares one.
- **Trademark:** none.
- **Stylesheet:** `euler.css`, written by the generator from the OTF with `pnpm generate-fonts` in `packages/input`. Don't edit it by hand. Its marks and big operators are drawn from the font's outlines and are licensed as the font is. The font draws no sizes of `↕`, so the input draws it itself.
