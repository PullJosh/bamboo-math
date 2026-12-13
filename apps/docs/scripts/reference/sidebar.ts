// Builds the reference's sidebar: each package, its entry points, and their
// exports grouped by kind.

import type { Site, SiteEntryPoint, SitePackage } from "./model.ts";

import { groupByKind } from "./kinds.ts";
import { examplesSections, findExamples } from "./examples.ts";
import { referenceRoot } from "./model.ts";
import { examplesUrl } from "./pages.ts";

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
    ...site.packages.map((sitePackage): SidebarItem => {
      const { entryPoints, pkg } = sitePackage;
      const [main, ...others] = entryPoints;
      return {
        collapsed: true,
        items: [
          ...examplesGroup(sitePackage),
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

/** The package's Examples index, with a page for each section under it. */
function examplesGroup(sitePackage: SitePackage): SidebarItem[] {
  const examples = findExamples(sitePackage.pkg);
  if (!examples) return [];
  const url = examplesUrl(sitePackage);
  return [
    {
      collapsed: true,
      items: examplesSections(examples.source).map(({ slug, title }) => ({
        link: `${url}/${slug}`,
        text: title,
      })),
      link: url,
      text: "Examples",
    },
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
