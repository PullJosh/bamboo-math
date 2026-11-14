import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import { defineConfig } from "vocs/config";

import remarkDisplayMath from "./remark-display-math";

export default defineConfig({
  title: "math-libraries",
  // Renders `$…$` and `$$…$$` math with KaTeX. Its stylesheet is imported in
  // src/pages/_root.css. Keep the `katex` dependency on the same version that
  // rehype-katex renders with, or the stylesheet's class names won't match.
  markdown: {
    remarkPlugins: [remarkMath, remarkDisplayMath],
    rehypePlugins: [rehypeKatex],
  },
  groupIcons: {
    // Icons for the framework tabs in code groups. Vocs's built-in `react`
    // icon is a "JSX" badge, and it has none for "Vanilla".
    customIcons: {
      vanilla: "vscode-icons:file-type-js",
      react: "vscode-icons:file-type-reactjs-official",
    },
  },
  sidebar: [
    { text: "Welcome", link: "/" },
    {
      text: "Input & Output",
      link: "/input-output",
      items: [
        {
          text: "Type Math",
          link: "/input-output/type",
          collapsed: true,
          items: [
            {
              text: "Getting Started",
              link: "/input-output/type/getting-started",
            },
            {
              text: "Plugins",
              link: "/input-output/type/plugins",
              collapsed: true,
              items: [
                {
                  text: "Built-in Plugins",
                  link: "/input-output/type/plugins/built-in-plugins",
                },
                {
                  text: "Custom Plugins",
                  link: "/input-output/type/plugins/custom-plugins",
                },
              ],
            },
          ],
        },
        { text: "Plain Text", link: "/input-output/plain-text" },
        { text: "LaTeX", link: "/input-output/latex" },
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
        { text: "Strands", link: "/representations/strands" },
        { text: "Structs", link: "/representations/structs" },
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
});
