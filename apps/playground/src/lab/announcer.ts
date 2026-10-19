// Sends announcements to screen readers in the screen reader lab, by whichever
// method the lab's switch picks, so the methods can be compared by ear. This
// is the lab's own rough announcer, not the input's.

export const methods = [
  { id: "live-assertive", label: "Live region (assertive)" },
  { id: "live-polite", label: "Live region (polite)" },
  { id: "notify-high", label: 'ariaNotify (priority "high")' },
  { id: "notify-normal", label: 'ariaNotify (priority "normal")' },
  {
    id: "live-suffix",
    label: "Live region (assertive), repeats made different",
  },
  {
    id: "platform",
    label: "By platform: ariaNotify, or a live region in Safari",
  },
  { id: "none", label: "None (silent)" },
] as const;

export type Method = (typeof methods)[number]["id"];

/**
 * Where the live regions sit. ChromeVox reads a live region with the context
 * around it, so at the end of `<main>` it adds "main end" to every message.
 */
export const regionsChoices = [
  {
    id: "main-end",
    label: "At the end of <main> (today; ChromeVox adds “main end”)",
  },
  { id: "body", label: "At the end of <body>, outside every landmark" },
  {
    id: "in-input",
    label:
      "Inside the input, beside the hidden textarea, emptied on focus and blur",
  },
] as const;

export type Regions = (typeof regionsChoices)[number]["id"];

export interface Sent {
  time: Date;
  method: Method;
  text: string;
  /** Why it wasn't sent, if it wasn't. */
  failed?: string;
}

export interface Announcer {
  /**
   * Sends `text` by `method`, replacing anything sent in the same task that
   * hasn't gone out yet, so only the latest of a burst is spoken.
   */
  announce(text: string, method: Method): void;
  /** Empties every live region and drops a message not yet sent. */
  clear(): void;
}

type Notifiable = HTMLElement & {
  ariaNotify?: (text: string, options?: { priority?: string }) => void;
};

/**
 * Creates an announcer. Its live regions are made now, empty, inside `host`,
 * since screen readers often miss regions added just before they change.
 * `ariaNotify` is called on `notifyOn()`, so the voice follows its language.
 * Every send, or failure to send, is passed to `onSent`.
 */
export function createAnnouncer(
  host: HTMLElement,
  notifyOn: () => HTMLElement,
  onSent: (sent: Sent) => void,
): Announcer {
  // Two regions per politeness, taking turns, so that saying the same text
  // twice in a row still changes a region.
  const regions = {
    assertive: [liveRegion("assertive"), liveRegion("assertive")],
    polite: [liveRegion("polite"), liveRegion("polite")],
  };
  host.append(...regions.assertive, ...regions.polite);
  const turn = { assertive: 0, polite: 0 };

  let pending: ReturnType<typeof setTimeout> | undefined;

  let suffix = false;
  const isSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(
    navigator.userAgent,
  );

  const send = (text: string, chosen: Method) => {
    const sent: Sent = { time: new Date(), method: chosen, text };
    let method = chosen;
    if (method === "platform") {
      const canNotify =
        typeof (notifyOn() as Notifiable).ariaNotify === "function";
      method = canNotify && !isSafari ? "notify-high" : "live-assertive";
      sent.text = `${text}  [${method}]`;
    }
    if (method === "live-suffix") {
      // A no-break space on every other message, so a repeat still differs.
      suffix = !suffix;
      const region = regions.assertive[0]!;
      region.textContent = suffix ? `${text} ` : text;
    } else if (method === "live-assertive" || method === "live-polite") {
      const politeness = method === "live-assertive" ? "assertive" : "polite";
      const pair = regions[politeness];
      turn[politeness] = 1 - turn[politeness];
      pair[1 - turn[politeness]]!.textContent = "";
      pair[turn[politeness]]!.textContent = text;
    } else if (method === "notify-high" || method === "notify-normal") {
      const target = notifyOn() as Notifiable;
      if (typeof target.ariaNotify === "function") {
        const priority = method === "notify-high" ? "high" : "normal";
        target.ariaNotify(text, { priority });
      } else {
        sent.failed = "This browser has no ariaNotify.";
      }
    } else {
      sent.failed = "Silent.";
    }
    onSent(sent);
  };

  return {
    announce(text, method) {
      clearTimeout(pending);
      pending = setTimeout(() => send(text, method), 0);
    },
    clear() {
      clearTimeout(pending);
      for (const region of [...regions.assertive, ...regions.polite]) {
        region.textContent = "";
      }
    },
  };
}

function liveRegion(politeness: "assertive" | "polite"): HTMLElement {
  const region = document.createElement("div");
  region.setAttribute("aria-live", politeness);
  region.setAttribute("aria-atomic", "true");
  region.className = "visually-hidden";
  return region;
}
