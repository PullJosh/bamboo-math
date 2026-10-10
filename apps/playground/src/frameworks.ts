// The frameworks the input's Examples tab can mount its input with. Each one
// has its own page, so the choice is in the URL: `/input/examples/svelte`.

export interface Framework {
  id: string;
  label: string;
}

export const frameworks: Framework[] = [
  { id: "svelte", label: "Svelte" },
  { id: "react", label: "React" },
  { id: "vanilla", label: "Vanilla" },
];

/** The Examples page that mounts the input with a framework. */
export function frameworkHref(id: string): string {
  return `/input/examples/${id}`;
}
