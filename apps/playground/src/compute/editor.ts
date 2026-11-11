import { pageHref } from "../packages.js";

// The compute editor's draft: the input and code being written. It lives in
// the page's address, so a card can open the editor on its own code and a
// draft survives a reload or can be shared, and in this browser's storage,
// so the editor opened with no address reopens the last draft.

/** What's written in the editor. */
export interface Draft {
  input: string;
  code: string;
}

const storageKey = "compute-editor-draft";

/** The editor's address, opened on `draft`. */
export function editorHref(draft: Draft): string {
  const query = new URLSearchParams({ input: draft.input, code: draft.code });
  return `${pageHref("compute", "editor")}?${query}`;
}

/** The draft in an address's query, if it has one. */
export function draftIn(search: string): Draft | undefined {
  const query = new URLSearchParams(search);
  const [input, code] = [query.get("input"), query.get("code")];
  return input === null && code === null
    ? undefined
    : { input: input ?? "", code: code ?? "" };
}

/** The last draft written in this browser, if there is one to read. */
export function savedDraft(): Draft | undefined {
  try {
    const text = localStorage.getItem(storageKey);
    const parsed: unknown = text ? JSON.parse(text) : undefined;
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as Draft).input === "string" &&
      typeof (parsed as Draft).code === "string"
    ) {
      return parsed as Draft;
    }
  } catch {
    // Storage can be blocked or full; the address still holds the draft.
  }
  return undefined;
}

/** Remembers `draft` for the next time the editor opens with no address. */
export function saveDraft(draft: Draft): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(draft));
  } catch {
    // As above: nothing to do when storage isn't available.
  }
}
