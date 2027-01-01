"use client";

// The reference's Connections page: every export as a dot in a web, with
// arrows to the exports it uses, and a panel about the one that's selected.
// The reference generator finds the connections (scripts/reference/
// connections.ts). The canvas is only for pointers; the search field and the
// panel's lists reach everything from the keyboard.

import {
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "vocs";

import type {
  ConnectionKind,
  ConnectionsFile,
} from "../../scripts/reference/connections.ts";

import { Drawing } from "./drawing.ts";
import {
  type Arrow,
  createWeb,
  type Dot,
  isType,
  search,
  showing,
  styleOf,
  type Web,
} from "./web.ts";

const kindOptions: { kind: ConnectionKind; label: string; title: string }[] = [
  {
    kind: "type",
    label: "Used in types",
    title: "Named in a signature or a type, or part of an inferred type",
  },
  {
    kind: "code",
    label: "Used in code",
    title: "Called or read by the code itself",
  },
  {
    kind: "private",
    label: "Through private helpers",
    title: "Reached only through code that its package doesn't export",
  },
];

/** The address's parameter for the selected export, and its value for one. */
const parameter = "export";
const keyOf = (dot: Dot) => dot.url.replace("/reference/", "");

export function Connections() {
  const [web, setWeb] = useState<Web>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    import("../reference-connections.gen.json").then(
      // JSON's types have no string literals.
      (file) => setWeb(createWeb(file.default as unknown as ConnectionsFile)),
      () => setFailed(true),
    );
  }, []);

  return (
    <div className="ml-web">
      <h1>Connections</h1>
      {web ? (
        <WebView web={web} />
      ) : (
        <p className="ml-web-message" role="status">
          {failed
            ? "The connections couldn’t be loaded. Reload the page to try again."
            : "Loading the connections…"}
        </p>
      )}
    </div>
  );
}

function WebView({ web }: { web: Web }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLElement>(null);
  const drawing = useRef<Drawing>(undefined);
  const [selected, setSelected] = useState(() => {
    const key = new URLSearchParams(location.search).get(parameter);
    return web.dots.find((dot) => keyOf(dot) === key);
  });
  /** The exports that were selected before this one, for the Back button. */
  const [past, setPast] = useState<Dot[]>([]);
  const [only, setOnly] = useState(false);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [kinds, setKinds] = useState<ReadonlySet<ConnectionKind>>(
    new Set(["type", "code"]),
  );

  const go = (dot: Dot | undefined, before: Dot[]) => {
    setSelected(dot);
    setPast(before);
    if (!dot) setOnly(false);
    else if (hidden.has(dot.package)) setHidden(toggled(hidden, dot.package));
  };
  const choose = (dot: Dot | undefined) => {
    if (dot !== selected) go(dot, dot && selected ? [...past, selected] : []);
  };
  const hide = (next: ReadonlySet<string>) => {
    setHidden(next);
    if (selected && next.has(selected.package)) go(undefined, []);
  };

  const shown = useMemo(
    () => showing(web, { hidden, kinds, only, selected }),
    [web, hidden, kinds, only, selected],
  );

  // The drawing outlives renders, so it calls whichever `choose` is latest.
  const latest = useRef({ choose, shown });
  useEffect(() => {
    latest.current = { choose, shown };
  });
  useEffect(() => {
    const current = new Drawing(canvas.current!, web, latest.current.shown, {
      covered() {
        // Vocs's Ask AI bar floats over the bottom of the page.
        const bar = 40;
        const box = panel.current?.getBoundingClientRect();
        if (!box) return { bottom: bar, right: 0 };
        const { width } = canvas.current!.getBoundingClientRect();
        // On a phone the panel is along the bottom (connections.css).
        return box.width < width - 2
          ? { bottom: bar, right: box.width }
          : { bottom: box.height, right: 0 };
      },
      onSelect: (dot) => latest.current.choose(dot),
    });
    drawing.current = current;
    return () => current.destroy();
  }, [web]);

  useEffect(() => drawing.current?.show(shown), [shown]);
  useEffect(() => {
    if (only) drawing.current?.fit();
    else if (selected) drawing.current?.reveal(selected);
    const address = new URL(location.href);
    if (selected) address.searchParams.set(parameter, keyOf(selected));
    else address.searchParams.delete(parameter);
    // Names are easier to read, and just as valid, with their slashes.
    address.search = address.search.replaceAll("%2F", "/");
    history.replaceState(history.state, "", address);
  }, [only, selected]);

  const hover = (dot?: Dot) => drawing.current?.hover(dot);
  return (
    <>
      <div className="ml-web-controls">
        <Search hover={hover} onChoose={choose} web={web} />
        <div aria-label="Connections to show" role="group">
          {kindOptions.map(({ kind, label, title }) => (
            <label key={kind} title={title}>
              <input
                checked={kinds.has(kind)}
                onChange={() => setKinds(toggled(kinds, kind))}
                type="checkbox"
              />
              {label}
            </label>
          ))}
        </div>
      </div>
      <div
        aria-label="Packages to show"
        className="ml-web-packages"
        role="group"
      >
        {web.packages.map((name) => (
          <button
            aria-pressed={!hidden.has(name)}
            key={name}
            onClick={() => hide(toggled(hidden, name))}
            onDoubleClick={() => {
              const others = web.packages.filter((other) => other !== name);
              const alone = others.every((other) => hidden.has(other));
              hide(new Set(alone ? [] : others));
            }}
            title="Click to show or hide. Double-click to show it alone."
            type="button"
          >
            <Marker package={name} />
            {name}
          </button>
        ))}
      </div>
      <div className="ml-web-view">
        <canvas
          aria-label="A web of every export, with arrows to the exports each one uses. Use the search field to open one."
          ref={canvas}
          role="img"
        />
        <p className="ml-web-key">
          <span>
            <Marker /> Function, constant or component
          </span>
          <span>
            <Marker ring /> Type or interface
          </span>
          <span>Arrows point to what’s used</span>
        </p>
        <div className="ml-web-zoom">
          <button
            aria-label="Zoom in"
            onClick={() => drawing.current?.zoomBy(1.5)}
            type="button"
          >
            +
          </button>
          <button
            aria-label="Zoom out"
            onClick={() => drawing.current?.zoomBy(1 / 1.5)}
            type="button"
          >
            −
          </button>
          <button onClick={() => drawing.current?.fit()} type="button">
            Fit
          </button>
        </div>
        {selected && (
          <aside
            aria-label="Selected export"
            className="ml-web-panel"
            key={selected.url}
            ref={panel}
          >
            <div className="ml-web-panel-bar">
              <button
                disabled={past.length === 0}
                onClick={() => go(past.at(-1), past.slice(0, -1))}
                type="button"
              >
                Back
              </button>
              <button onClick={() => setOnly(!only)} type="button">
                {only ? "Show the whole web" : "Show only its connections"}
              </button>
              <button onClick={() => choose(undefined)} type="button">
                Close
              </button>
            </div>
            <h2>{selected.name}</h2>
            <p className="ml-web-from">
              <Marker package={selected.package} ring={isType(selected)} />
              {selected.kind} in {selected.importPath}
            </p>
            <p>{selected.description}</p>
            <pre tabIndex={0}>{selected.declaration}</pre>
            <Link className="ml-web-link" to={selected.url}>
              Open its reference page
            </Link>
            <ConnectionList
              arrows={shown.arrows.filter((arrow) => arrow.source === selected)}
              end="target"
              hover={hover}
              onChoose={choose}
              title="Uses"
            />
            <ConnectionList
              arrows={shown.arrows.filter((arrow) => arrow.target === selected)}
              end="source"
              hover={hover}
              onChoose={choose}
              title="Used by"
            />
          </aside>
        )}
      </div>
    </>
  );
}

function Search(props: {
  hover: (dot?: Dot) => void;
  onChoose: (dot: Dot) => void;
  web: Web;
}) {
  const { hover, onChoose, web } = props;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const found = useMemo(() => search(web, query), [web, query]);
  const choose = (dot: Dot) => {
    setOpen(false);
    onChoose(dot);
  };
  return (
    <div
      className="ml-web-search"
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) setOpen(false);
      }}
      onKeyDown={({ key }) => {
        if (key === "Escape") setOpen(false);
      }}
    >
      <input
        aria-label="Find an export"
        autoComplete="off"
        onChange={({ target }) => {
          setQuery(target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={({ key }) => {
          if (key === "Enter" && found[0]) choose(found[0]);
        }}
        placeholder="Find an export"
        type="search"
        value={query}
      />
      {open && query.trim() && (
        <div className="ml-web-found">
          {found.length === 0 && <p>No export has that in its name.</p>}
          {found.map((dot) => (
            <DotButton
              dot={dot}
              hover={hover}
              key={dot.url}
              note={dot.package}
              onChoose={choose}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ConnectionList(props: {
  arrows: Arrow[];
  end: "source" | "target";
  hover: (dot?: Dot) => void;
  onChoose: (dot: Dot) => void;
  title: string;
}) {
  const { arrows, end, hover, onChoose, title } = props;
  const order = kindOptions.map(({ kind }) => kind);
  const sorted = [...arrows].sort(
    (a, b) =>
      order.indexOf(a.kind) - order.indexOf(b.kind) ||
      a[end].package.localeCompare(b[end].package) ||
      a[end].name.localeCompare(b[end].name),
  );
  return (
    <section>
      <h3>
        {title} <span>{arrows.length}</span>
      </h3>
      {arrows.length === 0 && <p>Nothing among the connections shown.</p>}
      {sorted.map((arrow) => (
        <DotButton
          dot={arrow[end]}
          hover={hover}
          key={arrow[end].url}
          note={
            arrow.via
              ? `through ${arrow.via.join(" → ")}`
              : arrow.kind === "type"
                ? "in types"
                : "in code"
          }
          onChoose={onChoose}
        />
      ))}
    </section>
  );
}

function DotButton(props: {
  dot: Dot;
  hover: (dot?: Dot) => void;
  note: string;
  onChoose: (dot: Dot) => void;
}) {
  const { dot, hover, note, onChoose } = props;
  return (
    <button
      className="ml-web-dot"
      onClick={() => onChoose(dot)}
      onPointerEnter={() => hover(dot)}
      onPointerLeave={() => hover()}
      type="button"
    >
      <Marker package={dot.package} ring={isType(dot)} />
      <code>{dot.name}</code>
      <small>{note}</small>
    </button>
  );
}

/** A dot or ring as the web draws it, in its package's color if it has one. */
function Marker(props: { package?: string; ring?: boolean }) {
  const style = props.package ? styleOf(props.package) : undefined;
  return (
    <i
      aria-hidden
      className="ml-web-marker"
      data-ring={props.ring || undefined}
      style={
        style && {
          ["--ml-web-color" as keyof CSSProperties]: `light-dark(${style.light}, ${style.dark})`,
        }
      }
    />
  );
}

/** The set without `item` if it has it, and with it if it doesn't. */
function toggled<T>(set: ReadonlySet<T>, item: T): ReadonlySet<T> {
  const next = new Set(set);
  if (!next.delete(item)) next.add(item);
  return next;
}
