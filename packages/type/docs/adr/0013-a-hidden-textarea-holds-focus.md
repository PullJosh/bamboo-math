# A hidden textarea holds the input's focus

- **Status:** Accepted
- **Date:** 2026-10-10

When an input has focus, the element that actually has it is a hidden `<textarea>` inside the input, not the drawn contents. The drawn contents are `aria-hidden` and can't be focused, and a click on them focuses the textarea. Key presses, copy, cut and paste are all read from the textarea. To the rest of the page, the input then behaves like any other input: it's in the tab order, it and another element never both have focus, and Tab moves on from it as usual.

We chose this over making the drawn element focusable with `tabindex="0"` because browsers only treat an editable element as a real input. Safari disables Cmd+C, Cmd+X and Cmd+V on a focused element that isn't editable unless there's a text selection, and older versions never fire `paste` there at all. A phone shows no on-screen keyboard for it, and IME composition never starts. MathQuill and Monaco use a hidden textarea for the same reasons, and MathLive a hidden contenteditable.

## Consequences

- The input keeps a placeholder text in the textarea. It was first kept selected so that Safari would enable copy and cut, but Safari turned out to enable them without a selection. What the placeholder is, and the fact that it isn't selected, are set by ADR 0015, because screen readers read it.
- Where the textarea sits and how big it is are set by ADR 0020, because screen reader focus outlines and screen magnifiers follow it.
- For now, key presses are read from `keydown` alone. Reading text from `input` and composition events, which phones and IMEs need, has a place to go but isn't done yet.
- Accessibility attributes such as the label go on the textarea, not on the element the input is mounted in.
