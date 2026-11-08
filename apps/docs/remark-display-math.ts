// remark-math turns a `$$` block into `<pre><code class="language-math">`.
// Vocs highlights every `<pre><code>` with Shiki before user rehype plugins
// run, so rehype-katex would only see a highlighted code block. This plugin
// runs after remark-math and outputs the block as a plain element instead,
// which rehype-katex still renders as display math.

type Node = {
  children?: Node[];
  data?: Record<string, unknown>;
  type: string;
  value?: string;
};

export default function remarkDisplayMath() {
  return (tree: Node) => {
    visit(tree);
  };
}

function visit(node: Node) {
  if (node.type === "math") {
    node.data = {
      ...node.data,
      hName: "div",
      hProperties: { className: ["math", "math-display"] },
      hChildren: [{ type: "text", value: node.value ?? "" }],
    };
  }
  node.children?.forEach(visit);
}
