# IBM Plex Math

The math font behind `@math-libraries/input/fonts/ibm-math.css`, shipped as its authors publish it (see `packages/input/docs/adding-a-font.md`).

- **Source:** IBM, https://github.com/IBM/plex, the release `@ibm/plex-math@1.1.0`, its latest. The files are its `ibm-plex-math.zip`'s own: `fonts/complete/otf/IBMPlexMath-Regular.otf`, `fonts/complete/woff2/IBMPlexMath-Regular.woff2` and `fonts/complete/woff2/license.txt`, here `OFL.txt` (the same bytes as `fonts/complete/otf/license.txt`). Not the `@ibm/plex-math` npm package, which runs a telemetry script when installed.
- **Version:** `Version 1.000`, as both files' `name` tables give it.
- **Files**, byte for byte as published (SHA-256):
  - `IBMPlexMath-Regular.woff2`, which the stylesheet loads: `5fc8851cc77b557289aaa90c06044ce113163fea386cd71109e2997c99ea8a8c`. Its WOFF2 header has no metadata or private block.
  - `IBMPlexMath-Regular.otf`, the generator's input, which isn't published with the package: `55b36d7d83fe8d319c02bb0dc63749e12a96c910c3aab4e7aaa18b7c176e4d2a`.
  - `OFL.txt`, the release's licence: `91c25c350d3cac39da2736d74f7ba37ef648f5237a4e330a240615bc8d8c4360`.
- **Licence:** SIL Open Font License 1.1 (`OFL-1.1`), in `OFL.txt`.
- **Reserved Font Name:** "Plex", as the release's licence declares it. Nothing modified from the font (the marks in the stylesheet, the stylesheet's name `ibm-math`, its classes) uses it.
- **Trademark:** "IBM Plex® is a trademark of IBM Corp, registered in many jurisdictions worldwide." (the font's `name` table). IBM doesn't endorse this package or the marks drawn from its font; `ibm-math` only names whose font it is.
- **Stylesheet:** `ibm-math.css`, written by the generator from the OTF with `pnpm generate-fonts` in `packages/input`. Don't edit it by hand. Its marks and big operators are drawn from the font's outlines and are licensed as the font is. The font draws no sizes of `/ \`, so the input draws those itself.
