import type { InputConfig } from "../config.js";
import { attributeValue } from "../semantic-style.js";
import { rangeOfRun, type PluginView, type RangeAnchor } from "../view.js";
import { drawnStrandAt, type DrawnStrand } from "./draw.js";

// Sets the plugins' semantic styles (ADR 0035) on the drawn beads' elements
// as `data-math-<name>` attributes, and takes away the ones no styler gives
// any more.

/** The semantic styles set on an input's drawn beads. */
export class SemanticStyles {
  /** The attributes set on each element, by name. */
  private set = new Map<Element, Set<string>>();

  /** Whether any attribute is set. */
  get any(): boolean {
    return this.set.size > 0;
  }

  /**
   * Works out every plugin's semantic styles for the view and sets them on
   * the beads drawn from `root`, in plugin order, so a later plugin's value
   * wins, as a later style's does within a plugin. A plugin whose
   * `semanticStyles` throws gives none, and its error is reported, as an
   * event listener's is, so it can't stop the input drawing. A style at
   * beads that aren't drawn gives nothing.
   */
  apply(config: InputConfig, view: PluginView, root: DrawnStrand): void {
    const wanted = new Map<Element, Map<string, string>>();
    for (const source of config.semanticStyles ?? []) {
      let styles;
      try {
        styles = source.semanticStyles(view);
      } catch (error) {
        reportError(error);
        continue;
      }
      for (const { at, attributes } of styles) {
        const runs =
          "runs" in at
            ? at.runs.map(({ start, end }) => ({
                path: start.path,
                start: start.gap,
                end: end.gap,
              }))
            : [rangeOfRun(at)];
        const elements = runs.flatMap((run) => elementsOf(root, run));
        for (const [name, given] of Object.entries(attributes)) {
          const value = attributeValue(given);
          if (value === undefined) continue;
          for (const element of elements) {
            const on = wanted.get(element) ?? new Map<string, string>();
            wanted.set(element, on);
            on.set(`data-math-${name}`, value);
          }
        }
      }
    }
    for (const [element, names] of this.set) {
      const on = wanted.get(element);
      for (const name of names) {
        if (!on?.has(name)) element.removeAttribute(name);
      }
    }
    this.set = new Map();
    for (const [element, on] of wanted) {
      for (const [name, value] of on) {
        if (element.getAttribute(name) !== value) {
          element.setAttribute(name, value);
        }
      }
      this.set.set(element, new Set(on.keys()));
    }
  }
}

/** The elements of the drawn beads in a strand range, if they're drawn. */
function elementsOf(root: DrawnStrand, at: RangeAnchor): Element[] {
  try {
    const { beads } = drawnStrandAt(root, at.path);
    return beads.slice(at.start, at.end).map((bead) => bead.element);
  } catch {
    return [];
  }
}
