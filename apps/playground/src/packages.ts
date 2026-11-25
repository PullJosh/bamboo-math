// The packages the playground shows and their tabs. Each tab is a page at
// `/<package>/<tab>`, and a part of a tab is a fragment on it:
// `/structs/examples#sets` is the structs examples, scrolled to sets.

export interface Tab {
  id: string;
  label: string;
  /** No bar under the tabs, so the open tab joins the page itself. */
  flush: boolean;
}

export interface Package {
  id: string;
  name: string;
  tabs: Tab[];
}

export const packages: Package[] = [
  {
    id: "input",
    name: "@math-libraries/input",
    tabs: [
      { id: "examples", label: "Examples", flush: true },
      { id: "review", label: "Review scenarios", flush: false },
      { id: "minimal", label: "Minimal", flush: true },
      { id: "screen-reader-lab", label: "Screen reader lab", flush: false },
      { id: "baseline-basics", label: "Baseline basics", flush: false },
      { id: "baseline-lab", label: "Baseline lab", flush: false },
      { id: "rendering", label: "Rendering", flush: false },
      { id: "fonts", label: "Math fonts", flush: false },
      { id: "font-marks-lab", label: "Font marks lab", flush: false },
    ],
  },
  {
    id: "structs",
    name: "@math-libraries/structs",
    tabs: [{ id: "examples", label: "Examples", flush: true }],
  },
  {
    id: "compute",
    name: "@math-libraries/compute",
    tabs: [
      { id: "examples", label: "Examples", flush: true },
      { id: "editor", label: "Editor", flush: true },
    ],
  },
];

/** The page for a package's tab, scrolled to a section if one is given. */
export function pageHref(
  packageId: string,
  tabId: string,
  section?: string | null,
): string {
  return `/${packageId}/${tabId}${section ? `#${section}` : ""}`;
}

/**
 * The page an old hash route such as `#/structs/examples/sets` now lives at,
 * with unknown parts replaced by defaults.
 */
export function pageOfHash(hash: string): string {
  const [packageId, tabId, section] = hash.replace(/^#\/?/, "").split("/");
  const pkg = packages.find((p) => p.id === packageId) ?? packages[0]!;
  const tab = pkg.tabs.find((t) => t.id === tabId) ?? pkg.tabs[0]!;
  const known = pkg.id === packageId && tab.id === tabId;
  return pageHref(pkg.id, tab.id, known ? section : null);
}
