import { defineConfig } from "vocs/config";

export default defineConfig({
  title: "MathBlocks",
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
      text: "Typing",
      link: "/typing",
      items: [
        {
          text: "Input",
          link: "/typing/input",
          items: [
            { text: "Getting Started", link: "/typing/input/getting-started" },
          ],
        },
        { text: "Plain Text", link: "/typing/plain-text" },
        { text: "LaTeX", link: "/typing/latex" },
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
      text: "Shared",
      link: "/shared",
      items: [{ text: "Structs", link: "/shared/structs" }],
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
