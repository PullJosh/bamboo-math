// The Examples tab's input, mounted with the React adapter, as a React app
// would. It reads and writes the contents the other islands share.
import "@math-libraries/input/dom/base.css";
import "@math-libraries/input/dom/renderers.css";
import type { Strand } from "@math-libraries/input";
import { MathInput } from "@math-libraries/input-react";
import { useStore } from "@nanostores/react";
import { Component, useMemo, type ReactNode } from "react";
import { inputConfig } from "./config.js";
import { contents, editingOptions, startOver } from "./examples-store.js";
import "./renderers.css";
import { readers, runReaders } from "./readers.js";
import { renderers } from "./renderers.js";

export default function ReactExample() {
  return (
    <StartOverOnError>
      <Example />
    </StartOverOnError>
  );
}

function Example() {
  const preferences = useStore(editingOptions);
  const config = useMemo(() => inputConfig(), []);
  // Nanostores hand out values as readonly; the input never changes them.
  const value = useStore(contents) as Strand;

  return (
    <MathInput
      value={value}
      onChange={(state) => contents.set(state.root)}
      config={config}
      preferences={preferences}
      onPreferenceChange={(name, chosen) => {
        if (name in preferences) {
          editingOptions.set({ ...preferences, [name]: chosen });
        }
      }}
      renderers={renderers}
      readers={readers}
      runReaders={runReaders}
      element="div"
      className="example-input"
      aria-label="Example"
    />
  );
}

/**
 * Starts the example over if the input throws, say because saved contents
 * from an older playground can't be loaded.
 */
class StartOverOnError extends Component<{ children: ReactNode }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown) {
    console.error(error);
    startOver();
    this.setState({ failed: false });
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
