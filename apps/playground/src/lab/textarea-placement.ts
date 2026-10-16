// The choices for where the input's hidden textarea sits and how it's hidden,
// so the screen reader lab can compare which ones screen reader focus outlines
// and screen magnifiers follow (see "Decide: where the hidden textarea sits"
// on the issue tracker). Each choice moves and sizes the textarea through
// `createInput`'s `unstable_placeTextarea`.

export const placeChoices = [
  { id: "corner", label: "1px at the input's top left (today)" },
  { id: "cover", label: "Covers the whole input, under the drawn math" },
  { id: "caret", label: "Follows the caret, caret-sized" },
  {
    id: "cover-caret",
    label: "Covers the whole input, its own caret moved to the drawn caret",
  },
] as const;

export type Place = (typeof placeChoices)[number]["id"];

export const hideChoices = [
  { id: "opacity", label: "opacity: 0 (today)" },
  { id: "transparent", label: "Transparent text, background and caret" },
] as const;

export type Hide = (typeof hideChoices)[number]["id"];

export const pointerChoices = [
  { id: "none", label: "none (today; Narrator with Firefox misses clicks)" },
  { id: "auto", label: "auto" },
] as const;

export type Pointer = (typeof pointerChoices)[number]["id"];

export interface Placement {
  place: Place;
  hide: Hide;
  pointer: Pointer;
  /** Draws the textarea's box, for checking where it is by eye. */
  show: boolean;
}

/** Where the textarea's box ends up, relative to the input's padding box. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
  /** The textarea's own padding, which moves its native caret. */
  paddingLeft: number;
  paddingTop: number;
}

/** Moves, sizes and hides the textarea as `placement` says. */
export function placeTextarea(
  placement: Placement,
  parts: {
    element: HTMLElement;
    textarea: HTMLTextAreaElement;
    caret: HTMLElement;
  },
): Box {
  const { element, textarea, caret } = parts;
  const box = boxFor(placement.place, element, textarea, caret);
  Object.assign(textarea.style, {
    position: "absolute",
    boxSizing: "border-box",
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    paddingLeft: `${box.paddingLeft}px`,
    paddingTop: `${box.paddingTop}px`,
    paddingRight: "0",
    paddingBottom: "0",
    // The native caret's height follows the font size, so match the drawn
    // caret's height where the native caret is meant to line up with it.
    fontSize:
      placement.place === "caret" || placement.place === "cover-caret"
        ? `${caret.getBoundingClientRect().height}px`
        : "",
    lineHeight: "1",
    whiteSpace: "pre",
    overflow: "hidden",
    zIndex: "0",
    pointerEvents: placement.pointer,
    ...(placement.hide === "opacity"
      ? {
          opacity: placement.show ? "0.5" : "0",
          color: "",
          background: "",
          caretColor: "",
        }
      : {
          opacity: "1",
          color: "transparent",
          background: "transparent",
          caretColor: "transparent",
        }),
    outline: placement.show ? "2px dashed red" : "",
    outlineOffset: "0",
  });
  if (placement.show && placement.hide === "opacity") {
    textarea.style.background = "rgb(255 0 0 / 0.25)";
  } else if (placement.show) {
    textarea.style.background = "rgb(255 0 0 / 0.12)";
  }
  return box;
}

function boxFor(
  place: Place,
  element: HTMLElement,
  textarea: HTMLTextAreaElement,
  caret: HTMLElement,
): Box {
  // Absolute positions are measured from the padding box, inside the border.
  const outer = element.getBoundingClientRect();
  const originX = outer.left + element.clientLeft;
  const originY = outer.top + element.clientTop;
  const at = caret.getBoundingClientRect();
  const caretX = at.left - originX;
  const caretY = at.top - originY;
  const whole = {
    left: 0,
    top: 0,
    width: element.clientWidth,
    height: element.clientHeight,
  };
  switch (place) {
    case "corner":
      return {
        left: 0,
        top: 0,
        width: 1,
        height: 1,
        paddingLeft: 0,
        paddingTop: 0,
      };
    case "cover":
      return { ...whole, paddingLeft: 0, paddingTop: 0 };
    case "caret":
      return {
        left: caretX - textBeforeCaret(textarea),
        top: caretY,
        width: Math.max(2, textBeforeCaret(textarea) + 2),
        height: at.height,
        paddingLeft: 0,
        paddingTop: 0,
      };
    case "cover-caret":
      return {
        ...whole,
        paddingLeft: Math.max(0, caretX - textBeforeCaret(textarea)),
        paddingTop: Math.max(0, caretY),
      };
  }
}

/**
 * How wide the textarea's text before its caret is, so its native caret can
 * be lined up with the drawn one (zero for the zero-width space).
 */
function textBeforeCaret(textarea: HTMLTextAreaElement): number {
  const before = textarea.value.slice(0, textarea.selectionStart);
  if (!before) return 0;
  const style = getComputedStyle(textarea);
  measure ??= document.createElement("canvas").getContext("2d")!;
  measure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return measure.measureText(before).width;
}

let measure: CanvasRenderingContext2D | undefined;
