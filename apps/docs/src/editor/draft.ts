// The editor's draft lives in the page's address, so an example can open the
// editor on its own code and a draft can be shared or survive a reload, and
// in this browser's storage, so the editor opened with no draft in its
// address reopens the last one.

import type { Draft } from "../components/example-code.ts";

export type { Draft };

/** Where the editor is. */
export const editorPath = "/editor";

/** The draft the editor opens on when it has no other. */
export const firstDraft: Draft = {
  compute: "simplifyArithmetic(input)",
  struct: `add(multiply(2, 3), multiply("x", 1), 0, negate(negate("a")))`,
};

/** The editor's address, opened on `draft`. */
export function editorHref(draft: Draft): string {
  const query = new URLSearchParams();
  if (draft.struct) query.set("struct", draft.struct);
  if (draft.compute) query.set("compute", draft.compute);
  return `${editorPath}?${query}`;
}

/** The draft in an address's query, if it has one. */
export function draftIn(search: string): Draft | undefined {
  const query = new URLSearchParams(search);
  const [struct, compute] = [query.get("struct"), query.get("compute")];
  return struct === null && compute === null
    ? undefined
    : { compute: compute ?? "", struct: struct ?? "" };
}

const storageKey = "bamboo-editor-draft";

/** The last draft written in this browser, if there is one to read. */
export function savedDraft(): Draft | undefined {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "");
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      typeof (parsed as Draft).struct === "string" &&
      typeof (parsed as Draft).compute === "string"
    ) {
      return parsed as Draft;
    }
  } catch {
    // Nothing saved, or storage is blocked: the address still holds a draft.
  }
  return undefined;
}

/** Remembers `draft` for the next time the editor opens with none. */
export function saveDraft(draft: Draft): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(draft));
  } catch {
    // As above: nothing to do when storage isn't available.
  }
}
