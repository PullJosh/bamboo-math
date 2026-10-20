// How the screen reader suite compares what a screen reader said with a
// Scenario's expected announcement (the automated testing strategy, #79):
// the announcement must appear in what was spoken, never as an exact match.

/** The words of a text, lowercased, without punctuation or spacing. */
function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * Whether the expected announcement appears in what a screen reader spoke,
 * as a run of whole words. Case, punctuation and spacing are ignored, since
 * screen readers change them, and phrases are joined, since a screen reader
 * can split one message across several.
 */
export function spokenIncludes(spoken: string[], expected: string): boolean {
  const heard = words(spoken.join(" "));
  const wanted = words(expected);
  if (wanted.length === 0) return true;
  for (let start = 0; start + wanted.length <= heard.length; start++) {
    if (wanted.every((word, i) => heard[start + i] === word)) return true;
  }
  return false;
}
