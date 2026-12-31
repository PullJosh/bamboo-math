import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { defineConfig } from "vocs/config";

import { codeLinks } from "./code-links";
import remarkDisplayMath from "./remark-display-math";
import { packageTypesCache } from "./twoslash-cache";
// The API reference's sidebar, which scripts/reference writes along with its
// pages. Run `pnpm reference` (or the `dev` or `build` task, which run it
// first) if it's missing.
import referenceSidebar from "./src/reference-sidebar.gen.json" with { type: "json" };

export default defineConfig({
  title: "Bamboo",
  // The logo and wordmark, shown in the top left in place of the title and
  // served from public/. The lettering is custom: Fuzzy Bubbles Bold (SIL
  // Open Font License) eroded to look like chalk, as outlines, so no font is
  // loaded. The two files differ only in the lettering's colour.
  logoUrl: {
    light: "/bamboo-wordmark-light.svg",
    dark: "/bamboo-wordmark-dark.svg",
  },
  // The tab icon: the logo without the wordmark, whose greens suit both themes.
  iconUrl: "/bamboo-logo.svg",
  // The image shown when a link is shared. The home page has its own, and
  // src/pages/_api/api/og.tsx draws the rest, with Vocs filling in `%title`
  // and `%description`. The URLs are whole, as sites that show previews don't
  // all accept a path. Vocs sends this function to the browser as text, so it
  // can't use anything from outside itself.
  ogImageUrl: (path) =>
    path === "/"
      ? "https://bamboomath.dev/social.png"
      : `https://bamboomath.dev/api/og?path=${path}&title=%title&description=%description`,
  // Renders `$…$` and `$$…$$` math with KaTeX. Its stylesheet is imported in
  // src/pages/_root.css. Keep the `katex` dependency on the same version that
  // rehype-katex renders with, or the stylesheet's class names won't match.
  markdown: {
    remarkPlugins: [remarkMath, remarkDisplayMath],
    rehypePlugins: [rehypeKatex],
  },
  // Links the package exports named in the reference examples' code to
  // their pages. See code-links.ts.
  codeHighlight: {
    transformers: [codeLinks()],
  },
  // Typechecks code blocks marked `twoslash` and adds type hovers to them.
  // Vocs leaves it off unless this key is set, despite its docs.
  twoslash: {
    // Keyed on the packages' built declarations too, so a changed doc comment
    // or type reaches samples whose text didn't change.
    typesCache: packageTypesCache(),
    twoslashOptions: {
      compilerOptions: {
        // Samples import the input's stylesheets (`import "….css"`), which
        // TypeScript can't resolve as modules.
        noUncheckedSideEffectImports: false,
        // React samples use the automatic runtime, as tsconfig.json does, so
        // they needn't import React. 4 is `ts.JsxEmit.ReactJSX`.
        jsx: 4,
      },
    },
  },
  groupIcons: {
    // Icons for the framework tabs in code groups. Vocs's built-in `react`
    // icon is a "JSX" badge, and it has none for "Vanilla".
    customIcons: {
      vanilla: "vscode-icons:file-type-js",
      react: "vscode-icons:file-type-reactjs-official",
    },
  },
  topNav: [
    {
      text: "Overview",
      link: "/welcome",
      // Every page but the home page and the other links' pages.
      match: (path) =>
        path !== "/" &&
        !path?.startsWith("/reference") &&
        !path?.startsWith("/editor"),
    },
    { text: "Reference", link: "/reference", match: "/reference" },
    { text: "Editor", link: "/editor", match: "/editor" },
    // Vocs's `socials` have no Tangled icon, and its `editLink` would point
    // the generated reference pages at files that aren't committed, so the
    // source gets a top nav link of its own.
    { text: "Source", link: "https://tangled.org/pulljosh.com/bamboo-math" },
  ],
  redirects: [
    // The Nemeth and UEB packages are now part of the braille one.
    { source: "/reference/nemeth", destination: "/reference/braille" },
    {
      source: "/reference/nemeth/:path*",
      destination: "/reference/braille/:path*",
    },
    { source: "/reference/ueb", destination: "/reference/braille" },
    {
      source: "/reference/ueb/:path*",
      destination: "/reference/braille/:path*",
    },
  ],
  sidebar: {
    "/reference": referenceSidebar,
    "/": [
      { text: "Welcome", link: "/welcome" },
      { text: "About These Docs", link: "/about-these-docs" },
      {
        text: "Representations",
        items: [
          { text: "Overview", link: "/representations" },
          { text: "Strands", link: "/representations/strands" },
          { text: "Structs", link: "/representations/structs" },
        ],
      },
      {
        text: "Typing Math",
        items: [
          { text: "Overview", link: "/input" },
          { text: "Create an Input", link: "/input/create-an-input" },
        ],
      },
    ],
  },
});
