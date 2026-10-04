import {
  bead,
  col,
  colArray,
  defineBeadType,
  grid,
  optional,
  row,
  slot,
  type Strand,
} from "@math-libraries/input";
import { z } from "zod";

const char = defineBeadType({
  name: "char",
  properties: z.object({ value: z.string() }),
});

const fraction = defineBeadType({
  name: "fraction",
  layout: col(slot("numerator"), slot("denominator")),
});

const subsup = defineBeadType({
  name: "subsup",
  layout: col(optional("sup"), optional("sub")),
});

const radical = defineBeadType({
  name: "radical",
  layout: row(optional("index"), slot("radicand")),
});

const matrix = defineBeadType({
  name: "matrix",
  layout: grid("cells", slot("entry")),
});

const sum = defineBeadType({
  name: "sum",
  layout: col(optional("upper"), optional("lower")),
});

const integral = defineBeadType({
  name: "integral",
  layout: col(optional("upper"), optional("lower")),
});

const limit = defineBeadType({
  name: "limit",
  layout: col(optional("upper"), optional("lower")),
});

const accent = defineBeadType({
  name: "accent",
  properties: z.object({ style: z.enum(["hat", "tilde", "bar"]) }),
  layout: slot("base"),
});

const piecewise = defineBeadType({
  name: "piecewise",
  properties: z.object({
    separator: z.enum([",", ";", "space", "if"]),
  }),
  layout: colArray("cases", row(slot("value"), slot("condition"))),
});

const system = defineBeadType({
  name: "system",
  layout: colArray("equations", slot("equation")),
});

// Quadratic formula
const strand: Strand = [
  bead(char, { value: "x" }),
  bead(char, { value: "=" }),
  bead(
    fraction,
    {},
    {
      numerator: [
        bead(char, { value: "-" }),
        bead(char, { value: "b" }),
        bead(char, { value: "±" }),
        bead(
          radical,
          {},
          {
            radicand: [
              bead(char, { value: "b" }),
              bead(subsup, {}, { sup: [bead(char, { value: "2" })] }),
              bead(char, { value: "-" }),
              bead(char, { value: "4" }),
              bead(char, { value: "a" }),
              bead(char, { value: "c" }),
            ],
          },
        ),
      ],
      denominator: [bead(char, { value: "2" }), bead(char, { value: "a" })],
    },
  ),
];

document.querySelector("pre")!.textContent = JSON.stringify(strand, null, 2);
