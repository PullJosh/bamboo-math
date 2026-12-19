// Math on an example's card or in the editor's previews: a strand, drawn as
// static math, so the reference shows math as an input draws it, in its
// built HTML, with no JavaScript and no tab stop. Screen readers hear it as
// an input reads it. It's set in STIX Two Math, as the example apps' math
// is.

import type { Strand } from "@bamboo-math/strands";

import { MathStatic } from "@bamboo-math/input-react";

export function MathView({ strand }: { strand: Strand }) {
  return (
    <span className="ml-math">
      {/* Its stylesheet is imported in src/pages/_root.css. */}
      <MathStatic font="stix-two" value={strand} />
    </span>
  );
}
