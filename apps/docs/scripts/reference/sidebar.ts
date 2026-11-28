// Builds the reference's sidebar: each package, its entry points, and their
// exports grouped by kind.

import type { Site, SiteEntryPoint } from "./model.ts";

import { groupByKind } from "./kinds.ts";
import { referenceRoot } from "./model.ts";

/** The shape of a Vocs sidebar item, which Vocs doesn't export a type for. */
export interface SidebarItem {
  collapsed?: boolean;
  items?: SidebarItem[];
  link?: string;
  text: string;
}

export function buildSidebar(site: Site): SidebarItem[] {
  return [
    { link: referenceRoot, text: "Overview" },
    ...site.packages.map(({ entryPoints, pkg }): SidebarItem => {
      const [main, ...others] = entryPoints;
      return {
        collapsed: true,
        items: [
          ...kindGroups(main!),
          ...others.map((other): SidebarItem => ({
            collapsed: true,
            items: kindGroups(other),
            link: other.url,
            text: other.entryPoint.importPath,
          })),
        ],
        link: main!.url,
        text: pkg.name,
      };
    }),
  ];
}

function kindGroups(siteEntryPoint: SiteEntryPoint): SidebarItem[] {
  return groupByKind(siteEntryPoint.pages, (page) => page.reflection).map(
    ({ items, kind }) => ({
      collapsed: true,
      items: items.map((page) => ({ link: page.url, text: page.name })),
      text: kind.plural,
    }),
  );
}
