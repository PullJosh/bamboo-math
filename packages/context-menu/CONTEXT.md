# Context menu

`contextMenu()`, a plugin that opens a menu of commands when the user right-clicks a math input or presses their context menu key. It's built only on the [input](../input/CONTEXT.md)'s public extension API.

The browser's own menu is of little use on an input's drawn math, which it takes for ordinary text on the page. This one offers what works there. Shift+right-click still opens the browser's.

## Language

**Menu**:
What opens over the page, holding groups of items. One input has at most one open.
_Avoid_: Popup, dropdown

**Item**:
One command in the menu. An item that's a choice, such as an editing mode, shows whether it's chosen.
_Avoid_: Entry, option, action

**Group**:
Items that belong together, set apart from the others by a line, sometimes with a heading.
_Avoid_: Section (the help screen has those), submenu

**Default item**:
An item the menu has unless the input author takes it out. Its feature always has another way to it, which `AGENTS.md` explains.
