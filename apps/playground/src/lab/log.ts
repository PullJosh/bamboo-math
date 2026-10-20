// What an input says, read from its own live region (ADR 0021), for the
// screen reader lab's announcement log.

/**
 * Calls `onSay` with each message the input mounted in `element` puts in its
 * live region, without the no-break space that makes a repeat a change.
 */
export function watchAnnouncements(
  element: HTMLElement,
  onSay: (text: string) => void,
): void {
  const region = element.querySelector("[data-math-input-live-region]");
  if (!region) throw new Error("The input has no live region.");
  new MutationObserver(() => {
    const text = (region.textContent ?? "").replace(/ $/, "");
    // Emptying the region on focus and blur says nothing.
    if (text !== "") onSay(text);
  }).observe(region, { childList: true, characterData: true, subtree: true });
}
