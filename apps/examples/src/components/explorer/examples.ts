// Entries to try, built as the input would build them when typed: `/`
// makes a fraction and `√` a radical, not characters.
import {
  bead,
  fraction,
  integral,
  radical,
  type Bead,
  type Strand,
} from "@math-libraries/strands";
import { chars, sup } from "../graphing/strands";

const frac = (numerator: Bead[], denominator: Bead[]): Bead =>
  bead(fraction, {}, { numerator, denominator });
const sqrt = (radicand: Bead[]): Bead => bead(radical, {}, { radicand });
/** An integral sign, with bounds or without. */
const int = (lower?: string, upper?: string): Bead =>
  lower === undefined || upper === undefined
    ? bead(integral)
    : bead(integral, {}, { lower: chars(lower), upper: chars(upper) });

export const examples: { label: string; strand: Strand }[] = [
  { label: "x²−5x+6", strand: [...chars("x"), sup("2"), ...chars("−5x+6")] },
  {
    label: "(x²−1)/(x−1)",
    strand: [frac([...chars("x"), sup("2"), ...chars("−1")], chars("x−1"))],
  },
  { label: "sin(x)/x", strand: [frac(chars("sin(x)"), chars("x"))] },
  { label: "1/(x−2)", strand: [frac(chars("1"), chars("x−2"))] },
  { label: "√x", strand: [sqrt(chars("x"))] },
  { label: "x³−8", strand: [...chars("x"), sup("3"), ...chars("−8")] },
  {
    label: "x²+y²=16",
    strand: [
      ...chars("x"),
      sup("2"),
      ...chars("+y"),
      sup("2"),
      ...chars("=16"),
    ],
  },
  { label: "3x+4=x−2", strand: chars("3x+4=x−2") },
  {
    label: "cos(x)=1/2",
    strand: [...chars("cos(x)="), frac(chars("1"), chars("2"))],
  },
  { label: "ax+by=c", strand: chars("ax+by=c") },
  {
    label: "f(x)=x³−3x",
    strand: [...chars("f(x)=x"), sup("3"), ...chars("−3x")],
  },
  {
    label: "1/3+1/6",
    strand: [
      frac(chars("1"), chars("3")),
      ...chars("+"),
      frac(chars("1"), chars("6")),
    ],
  },
  { label: "y<2x+1", strand: chars("y<2x+1") },
  { label: "x²<4", strand: [...chars("x"), sup("2"), ...chars("<4")] },
  {
    label: "x²+y²≤9",
    strand: [...chars("x"), sup("2"), ...chars("+y"), sup("2"), ...chars("≤9")],
  },
  { label: "∫x²dx", strand: [int(), ...chars("x"), sup("2"), ...chars("dx")] },
  {
    label: "∫₀² x²−1 dx",
    strand: [int("0", "2"), ...chars("x"), sup("2"), ...chars("−1dx")],
  },
  {
    label: "∫₀^π sin(x)dx",
    strand: [int("0", "π"), ...chars("sin(x)dx")],
  },
  {
    label: "∫₁^∞ 1/x² dx",
    strand: [
      int("1", "∞"),
      frac(chars("1"), [...chars("x"), sup("2")]),
      ...chars("dx"),
    ],
  },
  {
    label: "∫ x·eˣ dx",
    strand: [int(), ...chars("xe"), sup("x"), ...chars("dx")],
  },
  { label: "∫₀ˣ t dt", strand: [int("0", "x"), ...chars("tdt")] },
];
