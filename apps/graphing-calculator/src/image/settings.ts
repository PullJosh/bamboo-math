// How images look, remembered from one to the next so that a worksheet's
// graphs match. What's about one graph, such as its window, isn't.

export const sizes = { small: 240, medium: 360, large: 480 } as const;

export interface ImageSettings {
  size: keyof typeof sizes;
  grid: boolean;
  numbers: boolean;
  names: boolean;
  color: boolean;
}

const usual: ImageSettings = {
  size: "medium",
  grid: true,
  numbers: true,
  names: true,
  color: true,
};

const key = "bamboo-calc.image";

/** The settings used last, or the usual ones for any that are missing. */
export function savedSettings(): ImageSettings {
  let saved: Partial<Record<keyof ImageSettings, unknown>> = {};
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? "{}") ?? {};
  } catch {
    // Storage is off, or holds something else.
  }
  const flag = (name: "grid" | "numbers" | "names" | "color") =>
    typeof saved[name] === "boolean" ? saved[name] : usual[name];
  const size = saved.size as ImageSettings["size"];
  return {
    size: Object.hasOwn(sizes, size ?? "") ? size : usual.size,
    grid: flag("grid"),
    numbers: flag("numbers"),
    names: flag("names"),
    color: flag("color"),
  };
}

export function saveSettings(settings: ImageSettings) {
  try {
    localStorage.setItem(key, JSON.stringify(settings));
  } catch {
    // Storage is off or full, so they last only until the editor closes.
  }
}
