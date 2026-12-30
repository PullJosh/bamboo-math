# A plugin can mount on the page

- **Status:** Accepted
- **Date:** 2026-12-29

A context menu needs the page: it listens for right-clicks, adds elements, takes focus and gives it back. Plugins could only give data and handlers that the input runs, so a menu could be built around an input by an app, but not as a plugin that's installed in one step (ADR 0029). And what it would do for the user, such as copying, had no public way to it.

A plugin can now have **`mount(input)`**, called once the input is on the page, which may return a function that undoes it. The input gained what a plugin needs to act for the user, all of it on `Input`, where a toolbar or an on-screen keyboard can use it too:

- **`press(keyPress)`** runs a key press through the key handlers as the user's own. Unlike `act`, it's refused in a read-only or disabled input. A command given as keys can't be one that the keyboard lacks.
- **`copy()`, `cut()` and `paste()`** do what the user's own keys do. The first two have the browser fire its event (ADR 0009). A page can only read plain text from the clipboard, so `paste` remembers what an input on the same page last copied, and uses that if the text is still the same.
- **`focus({ quiet: true })`** gives focus back without reading the contents (ADR 0021), which the user has just left and which would talk over what a menu's command announced.
- **`caretBox`** says where the caret is drawn. It's `undefined` in a text mode, since browsers don't say where a text field's caret is.

**The input shows it has focus while anything in it does**, with `data-bamboo-focused` on its element: its focus ring, caret, selection and a text mode's preview stay, and a plugin's `view.focused` is `true`. So a menu a plugin puts in the input's element acts on a selection the user can still see. The stylesheet used `:focus-within` before, but in Chromium and Safari that doesn't see into a popover, and Firefox's does.

A mount lasts as long as its plugin is in the input's config, compared by its function: through edits, `setPlugins` with the same plugin, and text modes. A rich mode's own plugins are mounted only in that mode. One that throws is reported and doesn't stop the input.

`@bamboo-math/context-menu` is built on this, in a package of its own so that it can only use what's public.

## Considered options

- **A menu built into the input**, with an option for its items: rejected because it's the case for an extension point. Most inputs don't need one, and another author may want a toolbar or a tooltip.
- **A plugin's menu items as data**, drawn by the input: rejected for the same reason; it serves menus only.
- **The plugin finding the hidden textarea and firing events at it**: possible with no new API, and rejected because it ties every such plugin to how the input takes focus.
- **An `as: "user"` option on `act`** for edits a read-only input refuses: left out, since `press` covers it and keeps commands and keys the same.
- **`mount` declared from `/dom`**, by adding to the plugin type there, so the core's types never name the DOM's: rejected as too obscure.

## Consequences

- The core entry point's types now name the input's, and so the DOM's. Nothing from `/dom` is imported when it runs, which `built-ins.test.ts` still checks. A server's project without the DOM's types needs `skipLibCheck`, as most have.
- A plugin can now do things on the page that nobody using a keyboard or a screen reader can. The doc comment asks authors not to; nothing enforces it.
- A page's own `:focus-within` rule for an input doesn't apply while a plugin's popover has focus, in the browsers that stop there. `[data-bamboo-focused]` does.
- In a text mode the browser hides a text field's caret and selection while it isn't focused, and nothing can show them. The preview still highlights the math the selected text stands for.
- A right-click still doesn't move the caret (ADR 0024), where browsers' text fields differ among themselves. So a menu's Paste goes to where the caret was, not to where the pointer is.
