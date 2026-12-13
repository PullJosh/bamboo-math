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

## Amendment (2026-12-05): text from `input` and composition events

Text that reaches the textarea without a key press the input took is now typed too: dictation, a phone's keyboard, the emoji picker, AltGr characters a key handler didn't take, and IME compositions. Each character becomes a key press of that character alone, with no modifiers, so it goes through the same key handlers and shorthands as typing. A key press the input takes is canceled, so its text never arrives a second time.

- An `input` event of type `insertText` or `insertReplacementText` types its text. `deleteContentBackward` and `deleteContentForward` are Backspace and Delete, and `insertLineBreak` and `insertParagraph` are Enter. Other types are only cleared away.
- A composition is left in the textarea while it's under way: neither `input` events nor selection changes put the placeholder back until `compositionend`, which types the composed text. Key presses during a composition, and any with key code 229 (Safari's after `compositionend`, and a phone keyboard's unnamed keys), are skipped.

### Consequences

- What's being composed isn't drawn in the input, only in the IME's own window, until it's finished.
- Not yet tried on real devices: IMEs, dictation, and Android and iOS keyboards.
