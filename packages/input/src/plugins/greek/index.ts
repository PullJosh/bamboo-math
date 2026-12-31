import { defineShorthand, type Shorthand } from "../../shorthand.js";
import { definePlugin } from "../../plugin.js";

// The `greek` plugin (ADR 0029), made with the same public exports plugin
// authors use.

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

/**
 * The shorthands that turn the name of a Greek
 * letter into the letter, such as `alpha` into α and `Delta` into Δ.
 *
 * Names are matched with their case, so `delta` gives δ and `Delta` gives Δ.
 * Every lowercase letter has one, but only the capitals that look different
 * from Latin letters do: there's no `Alpha`, since Α looks like A. They're
 * listed on the help screen under "Greek letters".
 */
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
  // `-` types a minus sign by default (`defaultKeyMap`), so `−>` makes an
  // arrow too. It's left out of help, which lists `->`, the keys pressed.
  defineShorthand({ match: "−>", replace: "→" }),
];

/**
 * Lets people type Greek letters by name. Typing `theta` gives θ, and capitals
 * work too: `delta` gives δ, while `Delta` gives Δ.
 *
 * The name is replaced as soon as it's complete, and undo brings back the
 * letters that were typed. Every lowercase letter has a name. Among the
 * capitals, only those that look different from Latin letters do, so there's no
 * `Alpha`, since it would look just like A.
 *
 * `defaults()` includes this plugin. Turn it off with
 * `defaults({ greek: false })` if your users need to type something like `p`
 * times `i` without getting π. In your own list of plugins, it needs
 * {@link typing} beside it.
 */
export const greek = definePlugin("greek", () => ({
  shorthands: greekShorthands,
  requires: ["typing"],
}));
