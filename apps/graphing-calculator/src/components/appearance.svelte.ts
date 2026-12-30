// Whether the calculator is light or dark: as the system is, unless the user
// has chosen one, which is remembered for their next visit.
import { MediaQuery } from "svelte/reactivity";

export type Choice = "light" | "dark" | "system";

// The script in index.astro's head reads this too, so a page that was dark
// doesn't open light.
const key = "theme";

/** What was chosen before. Storage can be turned off, and then nothing was. */
function remembered(): Choice {
  try {
    const found = localStorage.getItem(key);
    return found === "light" || found === "dark" ? found : "system";
  } catch {
    return "system";
  }
}

class Appearance {
  readonly #system = new MediaQuery("prefers-color-scheme: dark");
  #choice: Choice = $state(remembered());

  get choice(): Choice {
    return this.#choice;
  }

  set choice(choice: Choice) {
    this.#choice = choice;
    // The page's own colors follow this, by theme.css.
    if (choice === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = choice;
    try {
      if (choice === "system") localStorage.removeItem(key);
      else localStorage.setItem(key, choice);
    } catch {
      // It still holds for this visit.
    }
  }

  get dark(): boolean {
    return this.#choice === "system"
      ? this.#system.current
      : this.#choice === "dark";
  }
}

export const appearance = new Appearance();
