import { bead, defineBeadType, type Strand } from "@math-libraries/input";
import { z } from "zod";

const char = defineBeadType({
  name: "char",
  properties: z.object({ value: z.string() }),
});
const subsup = defineBeadType({ name: "subsup", slots: ["sub", "sup"] });

// y=x²
const strand: Strand = [
  bead(char, { value: "y" }),
  bead(char, { value: "=" }),
  bead(char, { value: "x" }),
  bead(subsup, {}, { sup: [bead(char, { value: "2" })] }),
];

document.querySelector("pre")!.textContent = JSON.stringify(strand, null, 2);
