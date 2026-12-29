# User preferences live in preference stores, outside the input

- **Status:** Accepted
- **Date:** 2026-10-15

Five choices are user preferences, which the user can change while using the input: verbosity, braille code (Nemeth or UEB), arrow movement (`"layout"` or `"reading-order"`), Backspace and Delete (`"move"` or `"delete"`), and Up and Down to the edges. For each one, the input author may set a starting value and narrow the values the user can choose from. Leaving out the starting value gives the built-in default (verbose, Nemeth, layout, move, off), and leaving out the allowed values allows them all. With one value allowed, the user can't change it.

The input never holds its own copy of a user preference. Each one lives in a preference store, which holds one value and can be read, changed and watched. The input reads the store, watches for changes made outside it, and changes the store when the user changes the preference from the keyboard. Being changed inside the input and outside it are then the same thing: a change to the store. Each preference has its own store, so an input author can take braille code from a signed-in user's account and leave the rest alone. A preference with no store given uses the shipped localStorage store under its own key, so every input on the site shares it, across tabs too, with no config at all.

The store holds the user's raw choice, and each input decides what to use: the stored value if that input allows it, and otherwise its own starting value. An input never writes back a value it couldn't use, so an input that allows only verbose doesn't reset the user's superbrief for the others. A stored choice beats the input author's starting value, which is only where a user begins.

Preference stores are the core package's contract, aimed at the vanilla case. The framework adapters turn their own state into stores: React takes `preferences` and `onPreferenceChange`, controlling only the preferences listed, like `value` and `onChange`; Svelte binds the same object. A framework user only meets a preference store if they write one.

## Considered options

- **The input holds preferences, controlled or uncontrolled** like its value: rejected because the vanilla case would then have to sync several inputs and persist preferences by hand, and the default (persisted, shared, no config) would have to live inside the input anyway.
- **One store for all preferences**: rejected because a single preference couldn't come from somewhere else, such as braille code from the user's account.
- **Preferences set only by the input author**, as editing options: rejected because the user knows best how much they want to hear and how they like to move, and the input author can still force one value.

## Consequences

- Arrow movement, Backspace and Delete, and Up and Down to the edges leave the editing options. Moving the selection and editing read them from the preferences.
- Key handlers need to read the current preferences and change them, so the user can cycle verbosity with Alt/Option+Shift+V. They do it with the transaction's `preferences.get`, `set` and `allowed` (ADR 0019).
- `platform` leaves the editing options too. It isn't a choice about editing but a fact about where key presses come from: whatever owns the DOM detects it and passes it in beside the config, and tests pass it explicitly.
- Preferences persist per site, not across sites, which a page can't do. An input author who wants them to follow the user across devices gives stores backed by the user's account.

## Amendment (2026-10-17): no braille code preference in the first version

Braille has left the first version of screen reader support (see the amendment to ADR 0016), so braille code is not a user preference yet. The first version has four: verbosity, arrow movement, Backspace and Delete, and Up and Down to the edges. How braille is chosen, likely as a flat editing mode with a code, belongs to the separate effort on flat formats. The example of a braille code taken from a signed-in user's account still shows why each preference has its own store.

## Amendment (2026-12-05): Backspace and Delete default to `"delete"`

The built-in default for Backspace and Delete is now `"delete"`, which deletes the bead beside the caret and unwraps a bead from the edge of its slot. `"move"`, which moves the caret into, through and out of the bead, stays as the other value. The defaults are now verbose, Nemeth, layout, delete, off.

## Amendment (2026-12-29): the editing mode is a preference

Braille code comes back as part of a wider preference, the editing mode, whose values are the names the input author gives the input's modes (ADR 0043, not built yet).
