import { bead } from "./bead-type.js";
import { char, integral, limit, radical, sum } from "./bead-types.js";
import { defineShorthand, type Shorthand } from "./shorthand.js";

// The package's built-in shorthands, defined with the same public
// `defineShorthand` input authors use. None is a prefix of another, as the
// config requires (ADR 0008).

/** A shorthand that types `value` in place of the characters `text`. */
function symbol(text: string, value: string): Shorthand {
  return defineShorthand({
    name: text,
    match: text,
    replace: value,
    beadTypes: [char],
  });
}

/** A caret at the start of a slot of the first bead of the replacement. */
const inFirst = (slot: string) => ({ path: [{ bead: 0, slot }], gap: 0 });

/** Shorthands for structures: roots, sums, integrals and limits. */
export const structureShorthands: readonly Shorthand[] = [
  defineShorthand({
    name: "sqrt",
    match: "sqrt",
    replace: [bead(radical)],
    caret: inFirst("radicand"),
    beadTypes: [radical],
  }),
  defineShorthand({
    name: "cbrt",
    match: "cbrt",
    replace: () => [bead(radical, {}, { index: [bead(char, { value: "3" })] })],
    caret: inFirst("radicand"),
    beadTypes: [radical, char],
  }),
  defineShorthand({
    name: "nthroot",
    match: "nthroot",
    replace: [bead(radical, {}, { index: [] })],
    caret: inFirst("index"),
    beadTypes: [radical],
  }),
  defineShorthand({
    name: "sum",
    match: "sum",
    replace: [bead(sum, {}, { upper: [], lower: [] })],
    caret: inFirst("lower"),
    beadTypes: [sum],
  }),
  defineShorthand({
    name: "int",
    match: "int",
    replace: [bead(integral)],
    beadTypes: [integral],
  }),
  defineShorthand({
    name: "lim",
    match: "lim",
    replace: [bead(limit, {}, { lower: [] })],
    caret: inFirst("lower"),
    beadTypes: [limit],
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
