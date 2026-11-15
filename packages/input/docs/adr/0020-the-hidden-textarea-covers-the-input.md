# The hidden textarea covers the input, with its caret at the drawn caret

- **Status:** Accepted
- **Date:** 2026-10-17

Screen readers draw their focus outline around the focused element, and screen magnifiers follow the focused element or its text caret. The focused element is the hidden textarea (ADR 0013), which used to be 1px at the input's top left. So VoiceOver with Safari, Narrator and JAWS with Chrome outlined a tiny square in the corner, VoiceOver with Chrome outlined nothing, and magnifiers had no caret to follow.

The hidden textarea now covers the whole input, under the drawn contents, so the outline goes around the input as it does for any other field. Its padding moves its own caret onto the drawn caret, and its font size makes that caret as tall as the drawn one, so a magnifier that follows the text caret follows the input's caret. Both are updated after every draw and whenever the input's size changes. It stays hidden with `opacity: 0` and takes `pointer-events: auto`. The drawn contents sit above it, so clicks on the math land on the math, and a click on empty space in the input lands on the textarea and focuses it.

In the screen reader lab, the VoiceOver outline went around the whole input in Safari and Chrome. JAWS followed the textarea exactly in every placement tried. macOS Zoom and Windows Magnifier followed the caret, including into a fraction. Clicking to focus, copy in Safari, and browser zoom all kept working. NVDA draws no outline, even for plain inputs.

## Considered options

- **1px at the input's top left** (as before): rejected because outlines shrink to the corner and magnifiers stay there.
- **Covering the input, with its own caret left at the start**: the outline is right, but a magnifier that follows the text caret stays at the input's left edge.
- **A caret-sized textarea that follows the caret**: magnifiers follow it, but the outline is a sliver at the caret instead of the whole field.
- **Transparent text, background and caret** instead of `opacity: 0`: no screen reader tried needed it, since VoiceOver with Chrome outlines the `opacity: 0` textarea once it has a real size.
- **`pointer-events: none`**: rejected because Firefox then reports the textarea to Narrator as off-screen, and Narrator doesn't follow a click into the input.

## Consequences

- Narrator's outline is accepted as it is. It's misplaced on other web pages and native controls too. With Firefox it goes around the whole input, as it does in Desmos, and Narrator speaks the character the caret crossed. A plain textarea gets a box around the character after the caret instead.
- Up and Down do nothing in Narrator with Firefox, in the input and in a plain textarea alike. That's accepted, since it isn't ours to fix.
- Lining up the textarea's caret measures the text before its caret, which is zero wide for the zero-width space (ADR 0015).
- ZoomText, ChromeVox, TalkBack and VoiceOver on iOS weren't checked.
