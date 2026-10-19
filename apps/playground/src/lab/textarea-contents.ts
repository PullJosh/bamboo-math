// The choices for what the input's hidden textarea holds, so the screen reader
// lab can compare them by ear (see ADR 0015 in the input package for the one
// chosen). Each choice gives the textarea's value and selection for a state.

import {
  strandAt,
  type InputState,
  type PathStep,
  type Position,
  type Strand,
} from "@math-libraries/input";

export const holdsChoices = [
  { id: "underscore", label: "Selected “_” (today)" },
  { id: "space", label: "Selected space" },
  { id: "nbsp", label: "Selected no-break space" },
  { id: "zwsp", label: "Selected zero-width space (U+200B)" },
  { id: "wj", label: "Selected word joiner (U+2060)" },
  { id: "shy", label: "Selected soft hyphen (U+00AD)" },
  { id: "newline", label: "Selected newline" },
  { id: "zwsp-caret", label: "Zero-width space, caret after it, unselected" },
  { id: "shy-caret", label: "Soft hyphen, caret after it, unselected" },
  { id: "empty", label: "Nothing (breaks copy in Safari)" },
  { id: "linear-all", label: "The whole math as one line, caret synced" },
  {
    id: "linear-strand",
    label: "The caret's strand as one line, caret synced",
  },
  { id: "announcement", label: "The latest announcement" },
  {
    id: "pad-zwsp",
    label: "Zero-width spaces either side, swipes move the caret",
  },
  { id: "pad-wj", label: "Word joiners either side, swipes move the caret" },
  {
    id: "pad-nbsp",
    label: "No-break spaces either side, swipes move the caret",
  },
] as const;

/**
 * Padded choices hold spare characters either side of the caret, so a touch
 * screen reader's rotor swipes have something to move through. The lab turns
 * each move into an arrow press and puts the caret back in the middle.
 */
export const padding = 2;
export const isPadded = (holds: Holds) => holds.startsWith("pad-");

export type Holds = (typeof holdsChoices)[number]["id"];

export const echoChoices = [
  { id: "always", label: "Always" },
  { id: "not-windows", label: "Not on Windows (NVDA, JAWS, Narrator echo)" },
  { id: "never", label: "Never" },
] as const;

export type Echo = (typeof echoChoices)[number]["id"];

export const delayChoices = [
  { id: "0", label: "None" },
  { id: "75", label: "75 ms" },
  { id: "150", label: "150 ms" },
  { id: "250", label: "250 ms" },
] as const;

export type Delay = (typeof delayChoices)[number]["id"];

export interface Held {
  value: string;
  start: number;
  end: number;
}

const selected = (value: string): Held => ({
  value,
  start: 0,
  end: value.length,
});

const padded = (char: string): Held => ({
  value: char.repeat(padding * 2),
  start: padding,
  end: padding,
});

/** What the textarea holds for `state` under `holds`. */
export function heldFor(
  holds: Holds,
  state: InputState,
  latestAnnouncement: string,
): Held {
  switch (holds) {
    case "underscore":
      return selected("_");
    case "space":
      return selected(" ");
    case "nbsp":
      return selected(" ");
    case "zwsp":
      return selected("​");
    case "wj":
      return selected("⁠");
    case "shy":
      return selected("­");
    case "newline":
      return selected("\n");
    case "zwsp-caret":
      return { value: "​", start: 1, end: 1 };
    case "shy-caret":
      return { value: "­", start: 1, end: 1 };
    case "empty":
      return { value: "", start: 0, end: 0 };
    case "announcement":
      return {
        value: latestAnnouncement,
        start: latestAnnouncement.length,
        end: latestAnnouncement.length,
      };
    case "pad-zwsp":
      return padded("\u200B");
    case "pad-wj":
      return padded("\u2060");
    case "pad-nbsp":
      return padded("\u00A0");
    case "linear-all":
      return linearHeld(state, []);
    case "linear-strand":
      return linearHeld(state, state.selection.head.path);
  }
}

function linearHeld(state: InputState, base: PathStep[]): Held {
  const { text, offsets } = linearize(strandAt(state.root, base), base);
  const { anchor, head } = state.selection;
  const at = (position: Position) =>
    offsets.get(key(position.path, position.gap));
  const h = at(head) ?? 0;
  const a = at(anchor) ?? h;
  return { value: text, start: Math.min(a, h), end: Math.max(a, h) };
}

const key = (path: readonly PathStep[], gap: number) =>
  `${JSON.stringify(path)}|${gap}`;

const beadNames: Record<string, string> = {
  subsup: "script",
  radical: "root",
};

const slotNames: Record<string, string> = {
  sup: "superscript",
  sub: "subscript",
  upper: "upper limit",
  lower: "lower limit",
};

/**
 * A rough one-line form of `strand`, MathSpeak-ish: characters as themselves,
 * so a screen reader's read-character command says them, and structures as
 * words around their slots. Also the text offset of every position in it.
 */
export function linearize(
  strand: Strand,
  path: PathStep[],
): { text: string; offsets: Map<string, number> } {
  const offsets = new Map<string, number>();
  let text = "";
  const add = (words: string) => {
    if (text && !text.endsWith(" ")) text += " ";
    text += words + " ";
  };

  const walk = (beads: Strand, at: PathStep[]) => {
    beads.forEach((bead, index) => {
      offsets.set(key(at, index), text.length);
      if (bead.type === "char") {
        text += String(bead.properties.value);
        return;
      }
      const name = beadNames[bead.type] ?? bead.type;
      const slots = slotSteps(bead.slots, index);
      if (bead.type === "fraction") {
        add("fraction");
        slots.forEach(({ step, strand }, i) => {
          if (i > 0) add("over");
          walk(strand, [...at, step]);
        });
        add("end fraction");
        return;
      }
      add(name);
      slots.forEach(({ step, label, strand }) => {
        add(label);
        walk(strand, [...at, step]);
      });
      add(`end ${name}`);
    });
    offsets.set(key(at, beads.length), text.length);
  };
  walk(strand, path);
  return { text: text.trimEnd() || " ", offsets };
}

/** Every present slot of a bead, in stored order, with its path step. */
function slotSteps(
  slots: Record<string, unknown>,
  bead: number,
): { step: PathStep; label: string; strand: Strand }[] {
  const out: { step: PathStep; label: string; strand: Strand }[] = [];
  const isStrand = (value: unknown): value is Strand =>
    Array.isArray(value) &&
    value.every((item) => item && typeof item === "object" && "type" in item);
  for (const [name, value] of Object.entries(slots)) {
    if (value === null) continue;
    if (isStrand(value)) {
      out.push({
        step: { bead, slot: name },
        label: slotNames[name] ?? name,
        strand: value,
      });
      continue;
    }
    const items = value as unknown[];
    items.forEach((item, i) => {
      if (Array.isArray(item)) {
        item.forEach((cell, col) => {
          for (const [slot, strand] of Object.entries(
            cell as Record<string, Strand | null>,
          )) {
            if (!strand) continue;
            out.push({
              step: { bead, array: name, row: i, col, slot },
              label: `row ${i + 1} column ${col + 1}`,
              strand,
            });
          }
        });
      } else {
        for (const [slot, strand] of Object.entries(
          item as Record<string, Strand | null>,
        )) {
          if (!strand) continue;
          out.push({
            step: { bead, array: name, item: i, slot },
            label: `${name} ${i + 1} ${slotNames[slot] ?? slot}`,
            strand,
          });
        }
      }
    });
  }
  return out;
}
