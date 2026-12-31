import {
  bindingPowers,
  strandAt,
  type PathStep,
  type Strand,
} from "@bamboo-math/strands";
import type { BeadRole } from "../../define-bead.js";
import type { StrandRange } from "../../range.js";
import type { Transaction } from "../../transaction.js";

// What `/` takes into the numerator (input ADR 0042).

/**
 * The function is called with three arguments: `strand`, a list of the
 * characters and structures around the caret; `gap`, the caret's position in
 * that list; and `defaultStart`, the position where the numerator would start
 * by default. A position counts how many items come before it.
 *
 * Return the position where the numerator should start. Everything from there
 * to the caret goes into the numerator. Return `defaultStart` to keep the
 * default, or `gap` to leave the numerator empty.
 */
export type NumeratorRule = (
  strand: Strand,
  gap: number,
  defaultStart: number,
) => number;

/**
 * Where the numerator starts by default, for a caret at the end of `range`.
 *
 * It goes back from the caret to the start of the strand, an operator that
 * binds looser than operands side by side, or a bracket that's still open
 * there. A pair of brackets is passed over whole, with whatever is in it.
 */
export function defaultStart(tx: Transaction, range: StrandRange): number {
  const { config, parsed } = tx;
  const gap = range.end;
  const strand = strandAt(tx.state.root, range.path);
  const roles = strand.map((bead): BeadRole => {
    // The grammar knows the operators it reads, whoever wrote them.
    const infix = config.grammar?.parselets.find(
      (p) => p.kind === "infix" && p.operator?.(bead),
    );
    if (infix?.kind === "infix") {
      return infix.bindingPower < bindingPowers.implicitProduct
        ? "operator"
        : "operand";
    }
    const role = config.beadTypes.find(({ name }) => name === bead.type)?.role;
    return (typeof role === "function" ? role(bead) : role) ?? "operand";
  });

  /** Where each pair the parse found opens, by where it closes. */
  const opens = new Map<number, number>();
  /** The brackets the caret is inside, as far as the parse can tell. */
  const stillOpen = new Set<number>();
  for (const { path, open, close } of parsed?.pairs ?? []) {
    if (!samePath(path, range.path)) continue;
    if (close < gap) opens.set(close, open);
    else stillOpen.add(open);
  }
  // Only the parse can tell that the `|` of `|x` opens.
  for (const { kind, range: at } of parsed?.issues ?? []) {
    const { gap: index } = at.start;
    if (kind !== "unmatchedBracket") continue;
    if (!samePath(at.start.path, range.path)) continue;
    if (roles[index] !== "closing") stillOpen.add(index);
  }

  let start = gap;
  while (start > 0) {
    const last = start - 1;
    const open =
      opens.get(last) ??
      (roles[last] === "closing" ? openingOf(roles, last) : undefined);
    if (open !== undefined) {
      start = open;
      continue;
    }
    if (stillOpen.has(last)) break;
    if (roles[last] === "operator" || roles[last] === "opening") break;
    start = last;
  }
  return start;
}

/**
 * The opening bracket of the closing one at `close`, by their roles alone, for
 * brackets the grammar doesn't pair, or `undefined` when it has none.
 */
function openingOf(
  roles: readonly BeadRole[],
  close: number,
): number | undefined {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (roles[i] === "closing") depth++;
    if (roles[i] === "opening" && --depth === 0) return i;
  }
  return undefined;
}

type Path = readonly PathStep[];

function samePath(a: Path, b: Path): boolean {
  return a.length === b.length && a.every((step, i) => sameStep(step, b[i]!));
}

function sameStep(a: Path[number], b: Path[number]): boolean {
  const entries = Object.entries(a);
  return (
    entries.length === Object.keys(b).length &&
    entries.every(
      ([key, value]) =>
        (b as unknown as Record<string, unknown>)[key] === value,
    )
  );
}
