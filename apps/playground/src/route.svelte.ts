// Which package and tab the page shows, kept in the URL hash so it can be
// linked: `#/structs/examples/sets` is the structs examples, scrolled to sets.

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
    tabs: [{ id: "examples", label: "Examples", flush: true }],
  },
];

export interface Route {
  package: string;
  tab: string;
  /** A part of the tab to scroll to, if any. */
  section: string | null;
}

/** The route a hash stands for, with unknown parts replaced by defaults. */
function parse(hash: string): Route {
  const [packageId, tabId, section] = hash.replace(/^#\/?/, "").split("/");
  const pkg = packages.find((p) => p.id === packageId) ?? packages[0]!;
  const tab = pkg.tabs.find((t) => t.id === tabId) ?? pkg.tabs[0]!;
  return {
    package: pkg.id,
    tab: tab.id,
    section:
      pkg.id === packageId && tab.id === tabId && section ? section : null,
  };
}

export function hrefOf(route: Route): string {
  return `#/${route.package}/${route.tab}${route.section ? `/${route.section}` : ""}`;
}

function read(): Route {
  const route = parse(location.hash);
  // Rewrite bare or unknown hashes so the URL always names what is shown.
  if (location.hash !== hrefOf(route)) {
    history.replaceState(null, "", hrefOf(route));
  }
  return route;
}

export const route: Route = $state(read());

window.addEventListener("hashchange", () => Object.assign(route, read()));

export function navigate(to: Partial<Route>): void {
  location.hash = hrefOf({ ...route, section: null, ...to });
}

/**
 * Changes the route in place, adding no history entry and firing no
 * `hashchange`, for when the page itself moved (say, by scrolling).
 */
export function replaceRoute(to: Partial<Route>): void {
  Object.assign(route, to);
  history.replaceState(null, "", hrefOf(route));
}

export function currentPackage(): Package {
  return packages.find((p) => p.id === route.package)!;
}

export function currentTab(): Tab {
  return currentPackage().tabs.find((t) => t.id === route.tab)!;
}
