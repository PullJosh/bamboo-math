// Writes the stylesheets of the fonts the package ships (`fonts/<name>`),
// with the `math-font` command, from the built package. Run it with
// `pnpm generate-fonts`, which builds first.
import { mathFont } from "../dist/fonts/command.js";

// Each font's upstream OTF, the generator's input, and the upstream WOFF2
// for the stylesheet to load when its release has one. Without one, the
// stylesheet loads the OTF.
const fonts = [
  {
    name: "stix-two",
    font: "STIXTwoMath-Regular.otf",
    webFont: "STIXTwoMath-Regular.woff2",
  },
  { name: "latin-modern", font: "latinmodern-math.otf" },
  { name: "tex-gyre-termes", font: "texgyretermes-math.otf" },
  { name: "tex-gyre-pagella", font: "texgyrepagella-math.otf" },
  { name: "libertinus", font: "LibertinusMath-Regular.otf" },
  {
    name: "ibm-math",
    font: "IBMPlexMath-Regular.otf",
    webFont: "IBMPlexMath-Regular.woff2",
  },
  { name: "euler", font: "Euler-Math.otf" },
];

for (const { name, font, webFont } of fonts) {
  const folder = `fonts/${name}`;
  const args = [`${folder}/${font}`, "--name", name, "--out", "fonts"];
  if (webFont) args.push("--web-font", `${folder}/${webFont}`);
  console.log(`${mathFont(args)}\n`);
}
