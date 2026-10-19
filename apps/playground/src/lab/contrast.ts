// A readout of the contrast media queries, so the screen reader lab shows
// which of the input's contrast-mode styles (in its base.css and
// renderers.css) should apply: forced-colors modes (Windows contrast themes)
// and `prefers-contrast: more`.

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
