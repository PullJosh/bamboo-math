// The choices for how the input draws in forced-colors modes (Windows contrast
// themes) and with `prefers-contrast: more`, so the screen reader lab can
// compare which keep the caret, the range, empty slots and the focus outline
// visible (see "Prototype: the input in forced-colors and high-contrast modes"
// on the issue tracker). Each choice is a `data-contrast` value on the lab's
// `<main>`, styled in `contrast.css`.

export const contrastChoices = [
  { id: "today", label: "Nothing extra (today)" },
  {
    id: "system",
    label: "System colors and stronger mixes, through custom properties",
  },
  { id: "shapes", label: "Shapes instead of fills, in every mode" },
  { id: "adjust-none", label: "forced-color-adjust: none (keep our colors)" },
] as const;

export type Contrast = (typeof contrastChoices)[number]["id"];

/** What the page's contrast media queries match right now. */
export function contrastMedia(): string {
  const matches = (query: string) => matchMedia(query).matches;
  const forced = matches("(forced-colors: active)") ? "active" : "none";
  const contrast = ["more", "less", "custom"].find((value) =>
    matches(`(prefers-contrast: ${value})`),
  );
  const scheme = matches("(prefers-color-scheme: dark)") ? "dark" : "light";
  return (
    `forced-colors: ${forced} · prefers-contrast: ` +
    `${contrast ?? "no-preference"} · color scheme: ${scheme}`
  );
}

/** Calls `onChange` whenever any of the contrast media queries changes. */
export function watchContrastMedia(onChange: () => void): void {
  for (const query of [
    "(forced-colors: active)",
    "(prefers-contrast: more)",
    "(prefers-contrast: less)",
    "(prefers-contrast: custom)",
    "(prefers-color-scheme: dark)",
  ]) {
    matchMedia(query).addEventListener("change", onChange);
  }
}
