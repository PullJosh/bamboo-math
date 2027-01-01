// Builds the reference's sidebar: each package, with its examples and then a
// page for each of its exports, from A to Z.

import type { Site, SitePackage } from "./model.ts";

import { examplesSections, findExamples } from "./examples.ts";
import { referenceRoot } from "./model.ts";
import { connectionsUrl, examplesUrl } from "./pages.ts";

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
    { link: connectionsUrl, text: "Connections" },
    ...site.packages.map((sitePackage): SidebarItem => {
      return {
        collapsed: true,
        items: [...examplesGroup(sitePackage), ...exportItems(sitePackage)],
        link: sitePackage.url,
        text: sitePackage.pkg.name,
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

/** The exports of all the package's entry points in one list, by name. */
function exportItems(sitePackage: SitePackage): SidebarItem[] {
  return sitePackage.entryPoints
    .flatMap((siteEntryPoint) => siteEntryPoint.pages)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((page) => ({ link: page.url, text: page.name }));
}
