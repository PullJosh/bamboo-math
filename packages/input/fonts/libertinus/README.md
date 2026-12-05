# Libertinus Math

The math font behind `@math-libraries/input/fonts/libertinus.css`, shipped as its authors publish it (see `packages/input/docs/adding-a-font.md`).

- **Source:** the Libertinus Project, https://github.com/alerque/libertinus, the release `v7.051`, its latest. The files are its `Libertinus-7.051.zip`'s own: `static/OTF/LibertinusMath-Regular.otf` and `OFL.txt`.
- **Version:** `Version 7.051;RELEASE`, as the OTF's `name` table gives it.
- **Files**, byte for byte as published (SHA-256):
  - `LibertinusMath-Regular.otf`, which the stylesheet loads and the generator reads: `ded714b0d3808af527438ed7a85f16933133f66a12104c4a83db4cc248888011`. The release's `static/WOFF2/LibertinusMath-Regular.woff2` has no `MATH` table (upstream issue alerque/libertinus#594), so the stylesheet loads the OTF.
  - `OFL.txt`, the release's licence: `9aeecc8107c489ec1ec0068b0313e531a760edf3493705b32ab8ab8215a8794e`.
- **Licence:** SIL Open Font License 1.1 (`OFL-1.1`), in `OFL.txt`.
- **Reserved Font Names:** "Linux Libertine", "Biolinum" and "STIX Fonts", as the release's `OFL.txt` declares them. Nothing modified from the font (the marks in the stylesheet, the stylesheet's name, its classes) uses them.
- **Trademark:** none.
- **Stylesheet:** `libertinus.css`, written by the generator from the OTF with `pnpm generate-fonts` in `packages/input`. Don't edit it by hand. Its marks and big operators are drawn from the font's outlines and are licensed as the font is. The font draws no sizes of `↑ ↓ ↕`, so the input draws those itself.
