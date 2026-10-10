import { bead } from "./bead-type.js";
import { char, integral, limit, matrix, radical, sum } from "./bead-types.js";
import { defineShorthand, type Shorthand } from "./shorthand.js";

// The package's built-in shorthands, defined with the same public
// `defineShorthand` input authors use. None is a prefix of another, as the
// config requires (ADR 0008).

/** A shorthand that types `value` in place of the characters `text`. */
function symbol(text: string, value: string): Shorthand {
  return defineShorthand({
    match: text,
    replace: value,
  });
}

/** A caret at the start of a slot of the first bead of the replacement. */
const inFirst = (slot: string) => ({ path: [{ bead: 0, slot }], gap: 0 });

/** Shorthands for structures: roots, sums, integrals, limits and matrices. */
export const structureShorthands: readonly Shorthand[] = [
  defineShorthand({
    match: "sqrt",
    replace: [bead(radical)],
    caret: inFirst("radicand"),
  }),
  defineShorthand({
    match: "cbrt",
    replace: () => [bead(radical, {}, { index: [bead(char, { value: "3" })] })],
    caret: inFirst("radicand"),
  }),
  defineShorthand({
    match: "root",
    replace: [bead(radical, {}, { index: [] })],
    caret: inFirst("index"),
  }),
  defineShorthand({
    match: "sum",
    replace: [bead(sum, {}, { upper: [], lower: [] })],
    caret: inFirst("lower"),
  }),
  defineShorthand({
    match: "int",
    replace: [bead(integral)],
  }),
  defineShorthand({
    match: "lim",
    replace: [bead(limit, {}, { lower: [] })],
    caret: inFirst("lower"),
  }),
  defineShorthand({
    match: "matrix",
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

/** Shorthands for Greek letters, by name: lowercase, and distinct capitals. */
export const greekShorthands: readonly Shorthand[] = Object.entries({
  ...lowercaseGreek,
  ...capitalGreek,
}).map(([name, letter]) => symbol(name, letter));

/** Shorthands for symbols: ∞, ≤, ≥, ≠ and →. */
export const symbolShorthands: readonly Shorthand[] = [
  symbol("inf", "∞"),
  symbol("<=", "≤"),
  symbol(">=", "≥"),
  symbol("!=", "≠"),
  symbol("->", "→"),
];

/** The built-in shorthands. */
export const defaultShorthands: readonly Shorthand[] = [
  ...structureShorthands,
  ...greekShorthands,
  ...symbolShorthands,
];
