import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { defineConfig } from "vocs/config";

import remarkDisplayMath from "./remark-display-math";
import { packageTypesCache } from "./twoslash-cache";
// The API reference's sidebar, which scripts/reference writes along with its
// pages. Run `pnpm reference` (or the `dev` or `build` task, which run it
// first) if it's missing.
import referenceSidebar from "./src/reference-sidebar.gen.json" with { type: "json" };

export default defineConfig({
  title: "math-libraries",
  // Renders `$…$` and `$$…$$` math with KaTeX. Its stylesheet is imported in
  // src/pages/_root.css. Keep the `katex` dependency on the same version that
  // rehype-katex renders with, or the stylesheet's class names won't match.
  markdown: {
    remarkPlugins: [remarkMath, remarkDisplayMath],
    rehypePlugins: [rehypeKatex],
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
      link: "/",
      match: (path) => !path?.startsWith("/reference"),
    },
    { text: "Reference", link: "/reference", match: "/reference" },
  ],
  sidebar: {
    "/reference": referenceSidebar,
    "/": [
      { text: "Welcome", link: "/" },
      {
        text: "Input",
        link: "/input",
        items: [
          {
            text: "Getting Started",
            link: "/input/getting-started",
          },
          {
            text: "Defaults",
            link: "/input/defaults",
            items: [
              {
                text: "Editing",
                link: "/input/defaults/editing",
              },
              {
                text: "Bead Types",
                link: "/input/defaults/bead-types",
              },
              {
                text: "Shorthands",
                link: "/input/defaults/shorthands",
              },
            ],
          },
          {
            text: "Custom Plugins",
            link: "/input/custom-plugins",
          },
        ],
      },
      {
        text: "Graphing",
        link: "/graphing",
        items: [
          { text: "Graph", link: "/graphing/graph" },
          { text: "Graph Data", link: "/graphing/graph-data" },
        ],
      },
      {
        text: "Computation",
        link: "/computation",
        items: [
          { text: "Compute", link: "/computation/compute" },
          { text: "Answer Checking", link: "/computation/answer-checking" },
        ],
      },
      {
        text: "Representations",
        link: "/representations",
        items: [
          { text: "Structs", link: "/representations/structs" },
          { text: "Strands", link: "/representations/strands" },
          { text: "Plain Text", link: "/representations/plain-text" },
          { text: "LaTeX", link: "/representations/latex" },
        ],
      },
      {
        text: "Example Apps",
        link: "/example-apps",
        items: [
          {
            text: "Graphing Calculator",
            link: "/example-apps/graphing-calculator",
          },
          { text: "Graph API", link: "/example-apps/graph-api" },
        ],
      },
    ],
  },
});
