"use client";

// A card that expands into a dialog that fills the screen, to show more than
// the card has room for: `useExpanding` holds whether it's open, `ExpandButton`
// goes on the card, and `ExpandedCard` is the dialog. The editor's previews
// and the home page's JSON expand with it. Its styles are in expandable.css.

import { type ReactNode, type RefObject, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

/** The view transition name of a card while it expands or collapses. */
const EXPANDING = "ml-expanding";

export interface Expanding {
  /** For the card's element. */
  card: RefObject<HTMLElement | null>;
  close(): void;
  dialog: RefObject<HTMLDialogElement | null>;
  expand(): void;
  expanded: boolean;
  /** For the dialog, when it closes in some other way than `close`. */
  onClosed(): void;
}

export function useExpanding(): Expanding {
  const card = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [expanded, setExpanded] = useState(false);
  const change = (open: boolean) => {
    const from = open ? card.current : dialog.current;
    const to = open ? dialog.current : card.current;
    if (!from || !to || !dialog.current) return;
    const update = () => {
      flushSync(() => setExpanded(open));
      if (open) dialog.current?.showModal();
      else dialog.current?.close();
    };
    if (!document.startViewTransition) return update();
    // The card grows into the dialog, and the dialog shrinks back into
    // the card: one name, on whichever of them is showing, so the browser
    // morphs the one into the other.
    from.style.viewTransitionName = EXPANDING;
    const transition = document.startViewTransition(() => {
      from.style.viewTransitionName = "";
      to.style.viewTransitionName = EXPANDING;
      update();
    });
    // Closing it while it's still opening skips the rest of the animation,
    // which rejects `ready`; the update itself has still happened.
    transition.ready.catch(() => {});
    void transition.finished.finally(() => {
      to.style.viewTransitionName = "";
    });
  };
  return {
    card,
    close: () => change(false),
    dialog,
    expand: () => change(true),
    expanded,
    onClosed: () => setExpanded(false),
  };
}

export function ExpandButton(props: {
  disabled?: boolean;
  expanding: Expanding;
  /** What it expands, for screen readers. */
  label: string;
}) {
  return (
    <button
      aria-label={props.label}
      className="ml-icon-button"
      disabled={props.disabled}
      onClick={props.expanding.expand}
      title="Expand"
      type="button"
    >
      <ExpandIcon />
    </button>
  );
}

/**
 * The expanded card. It goes beside the card rather than in it, so that a
 * card that's a live region doesn't read the dialog out. Esc and a click
 * outside close it as the button does, shrinking it back into the card rather
 * than snapping shut.
 */
export function ExpandedCard(props: {
  /** Its contents, one above the other. They're only there while it's open. */
  children: ReactNode;
  expanding: Expanding;
  status?: string;
  title: string;
}) {
  const { close, dialog, expanded, onClosed } = props.expanding;
  const id = useId();
  return (
    <dialog
      aria-labelledby={`${id}-title`}
      className="ml-expanded"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClose={onClosed}
      ref={dialog}
      {...({ closedby: "any" } as object)}
    >
      {expanded ? (
        <>
          <div className="ml-expanded-head">
            <h2 id={`${id}-title`}>{props.title}</h2>
            {props.status ? (
              <span className="ml-tab-card-status">{props.status}</span>
            ) : null}
            <button
              aria-label="Close"
              autoFocus
              className="ml-icon-button"
              onClick={close}
              title="Close"
              type="button"
            >
              <CollapseIcon />
            </button>
          </div>
          {props.children}
        </>
      ) : null}
    </dialog>
  );
}

/** A corner arrow at the top right and bottom left, pointing out. */
function ExpandIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="16"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="16"
    >
      <path d="M13 4h7v7M11 20H4v-7" />
    </svg>
  );
}

/** The same corners, pointing in. */
function CollapseIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="16"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
      width="16"
    >
      <path d="M15 3v6h6M9 21v-6H3" />
    </svg>
  );
}
