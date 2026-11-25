# STIX Two Math

The math font behind `@math-libraries/input/fonts/stix-two.css`, shipped as its authors publish it (see `packages/input/docs/adding-a-font.md`).

- **Source:** the STIX Fonts Project, https://github.com/stipub/stixfonts, at the tag `v2.13b171`, its latest release. The release has no attached files, so the fonts are the tag's own: `fonts/static_otf/STIXTwoMath-Regular.otf`, `fonts/static_otf_woff2/STIXTwoMath-Regular.woff2` and `OFL.txt`.
- **Version:** `Version 2.13 b171`, as both files' `name` tables give it.
- **Files**, byte for byte as published (SHA-256):
  - `STIXTwoMath-Regular.woff2`, which the stylesheet loads: `094191335def3f0452c81ec0713cfc2f29bb6af8cecbf79b60881fbf2db97562`. Its WOFF2 header has no metadata or private block.
  - `STIXTwoMath-Regular.otf`, the generator's input, which isn't published with the package: `3a5f3f26f40d5698b3c62dd085d48d6663696a3f80825aab8b553d5097518e8c`.
  - `OFL.txt`, the release's licence: `0c8825913b60d858aacdb33c4ca6660a7d64b0d6464702efbb19313f5765861a`.
- **Licence:** SIL Open Font License 1.1 (`OFL-1.1`), in `OFL.txt`.
- **Reserved Font Name:** "TM Math", as the release's `OFL.txt` declares it. Nothing modified from the font (the marks in the stylesheet, the stylesheet's name, its classes) uses it.
- **Trademark:** "STIX Fonts™ is a trademark of The Institute of Electrical and Electronics Engineers, Inc." (`OFL.txt`); the font's `name` table says "STIX Fonts and STIX Two are trademarks" of the IEEE.
- **Stylesheet:** `stix-two.css`, written by the generator from the OTF with `pnpm generate-fonts` in `packages/input`. Don't edit it by hand. Its marks and big operators are drawn from the font's outlines and are licensed as the font is.
