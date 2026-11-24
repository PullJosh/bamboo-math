# The input reports edits to listeners added with `input.on`

- **Status:** Accepted
- **Date:** 2026-11-02
- **Amended:** 2026-11-23 by ADR 0032: listeners hear the states of drags and held transactions, marked `held`

`createInput` used to take an `onChange` option, called with the new state after every edit, including edits that only moved the selection. It was read once, so it couldn't be replaced or removed, and only one function could hear it.

Now code on the page listens with `input.on(type, listener)`, which returns a function that removes the listener. There are two events, named after a text field's:

- `input` when the contents changed.
- `selectionchange` when the anchor or head moved, whether or not the contents changed too. After an edit that does both, it comes second.

Each listener is given the new state. They're called after every edit made by a key press or `act`, once the input is drawn. As before, none is called when the state or value is replaced from code, nor when a press changes neither the contents nor the selection. Adding the same listener twice calls it once, as `addEventListener` does. A listener that throws doesn't stop the others or the edit: its error goes to `reportError`, as an event listener's does. `destroy()` removes every listener. `onChange` is gone, with no option kept beside `on`.

The React and Svelte adapters listen with `on` and keep their own props: `onChange` and `onchange` for the contents, `onSelectionChange` and `onselectionchange` for the selection.

## Considered options

- **DOM `CustomEvent`s on the input's element**: tried first, and rejected because it felt heavier to use. The names needed a prefix, such as `math-input-input`, since the hidden textarea's own `input` and `focus` events bubble to the same element (ADR 0013). The state sat in `event.detail`, the types needed an `addEventListener` overload, and a listener on the element outlived the input and heard the next one mounted there. Bubbling, `once` and `signal` came free, but nothing needed them yet.
- **One event, firing as `onChange` did**: rejected because most listeners only want the contents, and had to compare root strands to skip caret moves.
- **Keeping `onChange` beside `on`**: rejected as two ways to hear the same edit.
- **A `change` event on blur**, as a text field has: left out until something needs to know the user finished editing.

## Consequences

- A form can't listen once for every input in it; it adds a listener to each.
- A `<math-input>` custom element, if one is made, would dispatch DOM events of its own from these listeners.
- `onPreferenceChange` is still an option.
