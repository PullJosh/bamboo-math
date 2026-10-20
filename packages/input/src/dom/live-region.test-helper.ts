// For browser tests only: records what an input's live region says (the
// automated testing strategy, #79). Not part of the package's exports, and
// left out of its build.

/** The input's live region, inside the element it's mounted in. */
export function liveRegionOf(element: HTMLElement): HTMLElement {
  const region = element.querySelector<HTMLElement>("[aria-live]");
  if (!region) throw new Error("The input has no live region.");
  return region;
}

/** What `recordAnnouncements` gives. */
export interface AnnouncementRecorder {
  /**
   * Waits for messages the input hasn't sent yet, then gives everything the
   * region has said since recording started, oldest first, without the
   * no-break space that ends every other message.
   */
  said(): Promise<string[]>;
  /** Like `said`, but only the latest message, if any. */
  last(): Promise<string | undefined>;
  /** Stops recording. */
  stop(): void;
}

/**
 * Starts recording what the live region of the input mounted in `element`
 * says: each text it's given, but not its emptying.
 */
export function recordAnnouncements(
  element: HTMLElement,
): AnnouncementRecorder {
  const region = liveRegionOf(element);
  const said: string[] = [];
  const observer = new MutationObserver(() => {
    const text = region.textContent ?? "";
    if (text) said.push(text.replace(/ $/, ""));
  });
  observer.observe(region, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  const recorder: AnnouncementRecorder = {
    async said() {
      await settled();
      return [...said];
    },
    async last() {
      return (await recorder.said()).at(-1);
    },
    stop() {
      observer.disconnect();
    },
  };
  return recorder;
}

/**
 * Waits long enough for messages waiting on the end of their burst to be
 * sent, and for the mutation observer to see them.
 */
export function settled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 20));
}
