"use client";

// Math on an example's card or in the editor's previews: a strand, drawn by
// a read-only math input, so the reference shows math as an input draws it.
// It can be focused, selected and copied, and is read aloud, as the input
// is, but not changed. It's set in STIX Two Math, as the example apps' math
// is.

import type { Strand } from "@bamboo-math/strands";

import { MathInput } from "@bamboo-math/input-react";

export function MathView({ label, strand }: { label: string; strand: Strand }) {
  return (
    <MathInput
      aria-label={label}
      className="ml-math"
      // Its stylesheet is imported in src/pages/_root.css.
      font="stix-two"
      readOnly
      value={strand}
    />
  );
}
