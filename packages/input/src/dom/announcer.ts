/**
 * Sends an input's announcements to screen readers (ADR 0015, ADR 0021):
 * through its own assertive live region, or through the input author's
 * `announce` in its place.
 */
export interface Announcer {
  /**
   * The live region, empty, to put inside the input's element beside the
   * hidden textarea. None when the input author's `announce` takes the
   * messages instead.
   */
  readonly region: HTMLElement | undefined;
  /**
   * Sends `message` once the current burst ends, in place of any message
   * still waiting, so only the latest message of a burst is spoken.
   */
  say(message: string): void;
  /**
   * Drops any message still waiting and empties the region, so a screen
   * reader never reads an old message as part of the input.
   */
  empty(): void;
  /** Drops any message still waiting and removes the region. */
  destroy(): void;
}

/**
 * Creates an announcer: one that calls `announce` with each message, or, if
 * it's not given, one with a live region of its own.
 */
export function createAnnouncer(
  announce?: (message: string) => void,
): Announcer {
  const region = announce ? undefined : liveRegion();
  // A no-break space ends every other message, so a repeat still changes the
  // region (ADR 0015).
  let marked = false;
  const send =
    announce ??
    ((message: string) => {
      marked = !marked;
      region!.textContent = marked ? `${message} ` : message;
    });
  let waiting: ReturnType<typeof setTimeout> | undefined;
  const drop = () => {
    clearTimeout(waiting);
    waiting = undefined;
  };
  return {
    region,
    say(message) {
      drop();
      waiting = setTimeout(() => {
        waiting = undefined;
        send(message);
      }, 0);
    },
    empty() {
      drop();
      if (region) region.textContent = "";
    },
    destroy() {
      drop();
      region?.remove();
    },
  };
}

/** An empty assertive live region, hidden from view but not from screen readers. */
function liveRegion(): HTMLElement {
  const region = document.createElement("span");
  region.setAttribute("aria-live", "assertive");
  region.setAttribute("aria-atomic", "true");
  region.setAttribute("data-math-input-live-region", "");
  Object.assign(region.style, {
    position: "absolute",
    width: "1px",
    height: "1px",
    padding: "0",
    margin: "-1px",
    border: "0",
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
  });
  return region;
}
