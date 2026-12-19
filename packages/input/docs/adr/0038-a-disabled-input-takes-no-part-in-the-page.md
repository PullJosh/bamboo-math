# A disabled input takes no part in the page

- **Status:** Accepted
- **Date:** 2026-12-19

A read-only input (ADR 0037) keeps the user from changing its contents but still takes part in the page: it takes focus, sits in the tab order, and its selection moves. Pages also need an input the user can't use at all for now, such as an answer locked once it's submitted or a field that waits on an earlier step. That's what `disabled` is for on a text field, and it's the attribute React and Svelte authors reach for first.

So an input can be **disabled**: `createInput(el, { disabled: true })`, or `input.disabled = true` at any time, and a `disabled` prop in React and Svelte. It behaves as a `<textarea disabled>` does (Native first):

- **The user can't reach it.** The hidden textarea is itself `disabled`, so the input can't be focused, by the user or by `input.focus()`, leaves the tab order, and screen readers say it's unavailable. It needs no `aria-disabled` beside the native attribute. Disabling an input that has focus takes focus from it, since some browsers leave it on a field that's disabled.
- **Nothing the user does changes it, or its selection.** Presses on the drawn math and on pointer targets do nothing, a pointer gesture or drag under way is cancelled, and the gate from ADR 0037 refuses every transaction the user starts, not only those that change the contents.
- **Code still changes it.** Setting `value` or `state`, `act` and `hold` all work, as on a disabled field, whose `value` code still sets.
- **It's marked for styling** with `data-disabled` on the element. The default stylesheet fades its text, background and border as Chromium fades a disabled field, with GrayText in forced-colors mode, and shows the arrow cursor. Like the rest of the default stylesheet, the rule has no specificity.
- **It's independent of `readOnly`.** Disabling an input leaves `readOnly` as it was, as on a textarea, and an input that is both behaves as a disabled one.

**Overlays are told.** `PluginView` gains `disabled`, and its `readOnly` is `true` while the input is disabled: it says whether the user can change the contents, which is what an overlay that only edits needs to know, so `matrixResizing` and `scrubbableDecimals` draw nothing without knowing about disabled inputs.

## Considered options

- **Making the drawn math selectable as page text** while disabled, as some browsers let a disabled field's text be selected: rejected because the drawn contents are hidden from screen readers and aren't the text that's copied, so selecting them would copy nothing useful.
- **`PluginView.readOnly` meaning only the `readOnly` option**, with overlays checking `disabled` too: rejected because every overlay that only edits would need both checks, and one that missed `disabled` would show a handle the user can't use.
- **Reducing opacity** on the whole input to dim it: rejected because it also fades the focus ring and help screen inside the element, and browsers fade a disabled field's colors, not the field.
- **Refusing `act` and `hold`** while disabled: rejected for the same reason as on a read-only input (ADR 0037). Code isn't kept out, only the user.

## Consequences

- A toolbar that edits on the user's behalf checks `input.disabled` as well as `input.readOnly`, as a page disables its buttons beside a disabled field.
- Disabled inputs aren't submitted with forms because the input has no form participation; if it gains some, a disabled input should be left out, as a disabled field is.
