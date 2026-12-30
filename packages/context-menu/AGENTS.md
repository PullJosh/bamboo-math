# Context menu

## The menu is never the only way

For the sake of accessibility, any functionality included within the menu by default must also be achievable without using the menu.

Interpret and follow this rule by its intent, which is to maintain strong accessibility standards and avoid a situation where the menu is required for use of the input's features, especially if some users can't easily access it. Following that intent is more important than following the letter of the rule.

Many people can't easily open a context menu: a Mac keyboard has no key for it, Safari on iOS never opens one for a page, and some users of switches, voice control and screen readers won't find it. So, before adding a default item:

- Give the feature its other way first, in the input or its plugin, and then the item. A way that exists but that nobody would find, or that some of these users can't use either, doesn't meet the intent.
- Show an item only in inputs where that other way works. `src/default-groups.ts` asks the input's key handlers, so an input without `editing()` has no Undo item.
- Show the keys beside the item, so that the menu teaches the way that doesn't need it.

`test/default-groups.test.ts` holds each default item to this. A new item needs its line there.

## Only public API

The plugin imports only from the public entry points of `@bamboo-math/input`, and uses nothing in the input's DOM that isn't documented: anyone could have written it outside this repo. If it needs more, extend the public extension API in `packages/input` (root ADR 0004) and don't reach around it.
