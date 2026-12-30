"use client";

// An example card with tabs along its top, one for each panel, and room
// beside them for a status or buttons. The editor's previews and the home
// page's JSON are drawn in it. Its styles are in tab-card.css.

import { type ComponentProps, type ReactNode, useId, useRef } from "react";

export interface CardTab<Key extends string> {
  /** For its panel's element. */
  className?: string;
  key: Key;
  label: string;
  /** What it shows. A tab with nothing to show is disabled. */
  panel: ReactNode;
}

export function TabCard<Key extends string>({
  className,
  label,
  onChoose,
  tab,
  tabs,
  tools,
  ...attributes
}: Omit<ComponentProps<"section">, "children"> & {
  /** What the tabs are of, for screen readers. */
  label: string;
  onChoose(key: NoInfer<Key>): void;
  /** The tab that's open. */
  tab: Key;
  tabs: readonly CardTab<Key>[];
  /** What's beside the tabs, at the row's end. */
  tools?: ReactNode;
}) {
  const id = useId();
  const buttons = useRef(new Map<Key, HTMLButtonElement | null>());
  const enabled = tabs.filter(({ panel }) => panel != null);
  const choose = (next: CardTab<Key> | undefined) => {
    if (!next) return;
    onChoose(next.key);
    buttons.current.get(next.key)?.focus();
  };
  return (
    <section
      {...attributes}
      className={["ml-example ml-tab-card", className]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="ml-tab-card-head">
        <div
          aria-label={label}
          className="ml-tab-card-tabs"
          // Arrow keys move between the tabs, as in any tab list.
          onKeyDown={(event) => {
            const at = enabled.findIndex(({ key }) => key === tab);
            const count = enabled.length;
            const keys: Record<string, number> = {
              ArrowLeft: (at - 1 + count) % count,
              ArrowRight: (at + 1) % count,
              End: count - 1,
              Home: 0,
            };
            const next = keys[event.key];
            if (next === undefined) return;
            event.preventDefault();
            choose(enabled[next]);
          }}
          role="tablist"
        >
          {tabs.map((each) => {
            const { key, label: name, panel } = each;
            return (
              <button
                // There's no panel until there's something to show.
                aria-controls={panel == null ? undefined : `${id}-${key}`}
                aria-selected={tab === key}
                disabled={panel == null}
                id={`${id}-${key}-tab`}
                key={key}
                onClick={() => choose(each)}
                ref={(el) => {
                  buttons.current.set(key, el);
                }}
                role="tab"
                tabIndex={tab === key ? 0 : -1}
                type="button"
              >
                {name}
              </button>
            );
          })}
        </div>
        {tools ? <div className="ml-tab-card-tools">{tools}</div> : null}
      </div>
      {enabled.map((each) => (
        <div
          aria-labelledby={`${id}-${each.key}-tab`}
          className={["ml-tab-card-panel", each.className]
            .filter(Boolean)
            .join(" ")}
          hidden={tab !== each.key}
          id={`${id}-${each.key}`}
          key={each.key}
          role="tabpanel"
        >
          {each.panel}
        </div>
      ))}
    </section>
  );
}
