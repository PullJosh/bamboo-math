// Suggestions for a misspelled name in an error message.

/**
 * ` Did you mean "x"?`, naming the one of `names` nearest `name`, to end an
 * error message with; or nothing, if none is near enough.
 */
export function didYouMean(name: string, names: readonly string[]): string {
  const suggestion = closest(name, names);
  return suggestion === undefined ? "" : ` Did you mean "${suggestion}"?`;
}

/** The name nearest `name` by edit distance, if any is near enough. */
function closest(name: string, names: readonly string[]): string | undefined {
  let best: string | undefined;
  let bestDistance = Math.max(2, Math.floor(name.length / 2)) + 1;
  for (const candidate of names) {
    const distance = editDistance(name, candidate);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/** Levenshtein distance: the fewest one-character edits from a to b. */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (const [i, charA] of [...a].entries()) {
    const current = [i + 1];
    for (const [j, charB] of [...b].entries()) {
      current.push(
        Math.min(
          previous[j + 1]! + 1,
          current[j]! + 1,
          previous[j]! + (charA === charB ? 0 : 1),
        ),
      );
    }
    previous = current;
  }
  return previous[b.length]!;
}
