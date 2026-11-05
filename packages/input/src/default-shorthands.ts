import {
  bead,
  char,
  integral,
  limit,
  matrix,
  radical,
  sum,
} from "@math-libraries/beads";
import { defineShorthand, type Shorthand } from "./shorthand.js";
import { structuresSection } from "./shortcuts.js";

// The package's built-in shorthands, defined with the same public
// `defineShorthand` input authors use. None is a prefix of another, as the
// config requires (ADR 0008).

/**
 * A shorthand that types `value` in place of the characters `text`, listed
 * in the help screen under `value` in `section`.
 */
function symbol(text: string, value: string, section: string): Shorthand {
  return defineShorthand({
    match: text,
    replace: value,
    help: { name: value, section },
  });
}

/** How a structure shorthand describes itself for the help screen. */
const structure = (name: string) => ({ name, section: structuresSection });

/** A caret at the start of a slot of the first bead of the replacement. */
const inFirst = (slot: string) => ({ path: [{ bead: 0, slot }], gap: 0 });

/** Shorthands for roots: `sqrt`, `cbrt` and `root`. */
export const radicalShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "sqrt",
    help: structure("Square root"),
    replace: [bead(radical)],
    caret: inFirst("radicand"),
  }),
  defineShorthand({
    match: "cbrt",
    help: structure("Cube root"),
    replace: () => [bead(radical, {}, { index: [bead(char, { value: "3" })] })],
    caret: inFirst("radicand"),
  }),
  defineShorthand({
    match: "root",
    help: structure("Root with an index"),
    replace: [bead(radical, {}, { index: [] })],
    caret: inFirst("index"),
  }),
];

/** The shorthand for a sum: `sum`. */
export const sumShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "sum",
    help: structure("Sum"),
    replace: [bead(sum, {}, { upper: [], lower: [] })],
    caret: inFirst("lower"),
  }),
];

/** The shorthand for an integral: `int`. */
export const integralShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "int",
    help: structure("Integral"),
    replace: [bead(integral)],
  }),
];

/** The shorthand for a limit: `lim`. */
export const limitShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "lim",
    help: structure("Limit"),
    replace: [bead(limit, {}, { lower: [] })],
    caret: inFirst("lower"),
  }),
];

/** Shorthands for matrices: `matrix` and `[]`. */
export const matrixShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "matrix",
    help: structure("2 by 2 matrix"),
    replace: () => [
      bead(
        matrix,
        {},
        {
          cells: [0, 1].map(() => [0, 1].map(() => ({ entry: [] }))),
        },
      ),
    ],
    caret: {
      path: [{ bead: 0, array: "cells", row: 0, col: 0, slot: "entry" }],
      gap: 0,
    },
  }),
  defineShorthand({
    match: "[]",
    help: structure("1 by 1 matrix"),
    replace: () => [
      bead(
        matrix,
        {},
        {
          cells: [[{ entry: [] }]],
        },
      ),
    ],
    caret: {
      path: [{ bead: 0, array: "cells", row: 0, col: 0, slot: "entry" }],
      gap: 0,
    },
  }),
];

const lowercaseGreek = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  omicron: "ο",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  tau: "τ",
  upsilon: "υ",
  phi: "φ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
};

// Only the capitals that look different from Latin letters. Matched
// case-sensitively, so "Delta" gives Δ and "delta" gives δ.
const capitalGreek = {
  Gamma: "Γ",
  Delta: "Δ",
  Theta: "Θ",
  Lambda: "Λ",
  Xi: "Ξ",
  Pi: "Π",
  Sigma: "Σ",
  Upsilon: "Υ",
  Phi: "Φ",
  Psi: "Ψ",
  Omega: "Ω",
};

/** Shorthands for structures: roots, sums, integrals, limits and matrices. */
export const structureShorthands: readonly Shorthand[] = [
  ...radicalShorthands,
  ...sumShorthands,
  ...integralShorthands,
  ...limitShorthands,
  ...matrixShorthands,
];

/** Shorthands for Greek letters, by name: lowercase, and distinct capitals. */
export const greekShorthands: readonly Shorthand[] = Object.entries({
  ...lowercaseGreek,
  ...capitalGreek,
}).map(([name, letter]) => symbol(name, letter, "Greek letters"));

/** Shorthands for symbols: ∞, ≤, ≥, ≠ and →. */
export const symbolShorthands: readonly Shorthand[] = [
  symbol("inf", "∞", "Symbols"),
  symbol("<=", "≤", "Symbols"),
  symbol(">=", "≥", "Symbols"),
  symbol("!=", "≠", "Symbols"),
  symbol("->", "→", "Symbols"),
];

/** The built-in shorthands. */
export const defaultShorthands: readonly Shorthand[] = [
  ...structureShorthands,
  ...greekShorthands,
  ...symbolShorthands,
];
