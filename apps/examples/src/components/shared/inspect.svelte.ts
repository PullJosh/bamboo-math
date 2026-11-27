// Hovering a piece of a preview shows its code in a popover, and clicking
// it pins the popover open. An `Inspector` holds what's hovered and what's
// pinned; `InspectArea` provides one, and the previews mark their pieces
// with the attachment `useInspect()` returns.
import type { Bead, Strand } from "@math-libraries/strands";
import type { Node } from "@math-libraries/structs";
import { getContext, setContext } from "svelte";
import type { Attachment } from "svelte/attachments";

/** A piece of a preview: what its code is printed from. */
export type Inspected =
  | { readonly kind: "strand"; readonly value: Strand }
  | { readonly kind: "bead"; readonly value: Bead }
  /** A slot array item (`SlotArrayItem`), or a grid's row of them. */
  | { readonly kind: "item"; readonly value: unknown }
  | { readonly kind: "struct"; readonly value: Node };

export interface Mark {
  readonly target: Inspected;
  readonly element: HTMLElement;
}

export class Inspector {
  hovered = $state.raw<Mark | null>(null);
  pinned = $state.raw<Mark | null>(null);
}

const key = Symbol("inspector");

export function provideInspector(inspector: Inspector) {
  setContext(key, inspector);
}

/**
 * An attachment for each piece of a preview: hovering it shows its code,
 * and clicking pins it. Outside an `InspectArea` it does nothing.
 */
export function useInspect(): (target: Inspected) => Attachment<HTMLElement> {
  const inspector = getContext<Inspector | undefined>(key);
  return (target) => (element) => {
    if (!inspector) return;
    // The innermost piece under the pointer is the one shown.
    const over = (event: PointerEvent) => {
      event.stopPropagation();
      inspector.hovered = { target, element };
    };
    const click = (event: MouseEvent) => {
      event.stopPropagation();
      inspector.pinned =
        inspector.pinned?.element === element ? null : { target, element };
    };
    element.addEventListener("pointerover", over);
    element.addEventListener("click", click);
    element.classList.add("inspectable");
    return () => {
      element.removeEventListener("pointerover", over);
      element.removeEventListener("click", click);
      if (inspector.hovered?.element === element) inspector.hovered = null;
      if (inspector.pinned?.element === element) inspector.pinned = null;
    };
  };
}
