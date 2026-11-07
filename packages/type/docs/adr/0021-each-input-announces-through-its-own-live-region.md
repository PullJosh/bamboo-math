# Each input announces through its own live region

- **Status:** Accepted (provisional until tested with blind users)
- **Date:** 2026-10-19

Announcements go through one assertive live region (ADR 0015). That region sits inside the input's element, beside the hidden textarea. The input creates it, empty, when it's mounted, and `destroy` removes it. Each input on a page has its own, so inputs never share or talk over a region, and the region goes wherever the input goes: into a dialog, a shadow root, or a React or Svelte component, with nothing extra to set up.

The region is emptied whenever focus enters or leaves the input. Otherwise ChromeVox reads the last announcement as part of the input when it gains focus, and an NVDA or JAWS user moving through the page in browse mode meets it as page text. Emptying on focus covers announcements made while the input didn't have focus, such as one made through `input.act(…)` by a button elsewhere on the page. While the input has focus, the no-break space on every other message stays, so a repeat still changes the region.

The live region is the default announcer, and an input author can replace it. The `announce` option, `announce(message: string) => void`, takes each announcement's text instead, and the input then creates no region. The React and Svelte adapters pass it through. Only the latest message of a burst reaches it, since that rule stays inside the input. With it, an input author can send announcements to an announcer the rest of their app already uses, try `ariaNotify` once it reaches every screen reader, or collect them in tests.

In the screen reader lab, ChromeVox and VoiceOver on macOS read announcements cleanly from inside the input, and ChromeVox spoke no leftover on focus, including after a message sent while focus was elsewhere. At the end of `<main>`, ChromeVox added "main end" to every announcement.

## Considered options

- **One region shared by every input, appended to `<body>`**: ChromeVox read it cleanly, both in announcements and on focus. Rejected because `dialog.showModal()` and `inert` silence everything outside the dialog, live regions included, and VoiceOver ignores live regions outside an `aria-modal` dialog, so an input in a modal would say nothing. It would also need page-wide state for who creates and removes the region, and it writes outside the input author's element.
- **At the end of `<main>`** (where the lab first had it): rejected because ChromeVox adds "main end" to every announcement.
- **A host element the input author chooses**: rejected in favor of `announce`, which covers it and also lets an author change how messages are sent.
- **Emptying the region a moment after each message as well**: not done for now, since emptying on focus and blur covers the leftovers seen so far. It would add a timer, and a short delay could clip a message on a slow speech queue.
- **Structured messages for `announce`**, with the input or a language beside the text: not needed yet, since speech is English-only and an adapter's closure can already capture the input. A second argument can be added later without breaking anything.

## Consequences

- An input author who gives `announce` takes on everything the input's own region does: emptying, repeats, and where the region sits.
- Browser tests read the region inside the input (see the automated testing strategy, #79). Unit tests can pass `announce` instead.
- Not yet checked by hand: NVDA, which the NVDA checks in CI will cover once the region is built (see the automated testing strategy, #79), along with VoiceOver on iOS and TalkBack.
- In NVDA, switching to browse mode inside the input keeps focus there, so the last announcement can still be read until focus leaves.
