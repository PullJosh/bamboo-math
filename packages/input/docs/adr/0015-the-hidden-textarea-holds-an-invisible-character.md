# The hidden textarea holds an invisible character, and announcements go through one live region

- **Status:** Accepted (provisional until tested with blind users)
- **Date:** 2026-10-12

Screen readers speak on their own while a user edits the input, whatever the page does. NVDA, JAWS and Narrator echo every typed character from the keystroke, even when the page cancels it. After caret keys and deletions, they read whatever is at the hidden textarea's caret (ADR 0013). So what the textarea holds is heard, and the input's own announcements are heard alongside it.

The hidden textarea holds a single zero-width space (U+200B), unselected, with the caret after it. In the screen reader lab, JAWS, Narrator and VoiceOver said nothing extra with it on arrows, typing or deleting. The old selected `_` was read by JAWS as "underline, selection deleted". Copy, cut and paste still work in Safari without a selection. NVDA still says "blank" before announcements after caret keys, whatever the textarea holds and however long announcements are delayed. Desmos has the same behavior, so we accept it.

Announcements go through one assertive live region, kept on the page from the start. Every other message ends with a no-break space, so a repeated message still changes the region; without it, VoiceOver with Chrome stops speaking repeats. Only the latest message of a burst is sent, since no politeness or priority setting interrupts the same way in every screen reader.

The input announces typed characters itself only when the platform isn't Windows, where NVDA, JAWS and Narrator already speak them and announcing them again doubles them. VoiceOver doesn't echo them, since the input cancels the keystroke.

## Considered options

- **A one-line form of the math in the textarea, with its caret kept in step** (as Monaco does with code): rejected because every screen reader reads a character on every arrow press, on top of the announcement, and they disagree about which one: JAWS reads the character crossed, NVDA the one after the caret, and Narrator sometimes "newline". Around structures that character is often a space. It would have let the screen reader's own read-line and read-character commands say math.
- **The latest announcement in the textarea**: rejected because JAWS and NVDA read the label or "blank" before it, and it gave nothing the live region didn't.
- **Other static placeholders** (`_`, a space, a no-break space, nothing, a word joiner, a soft hyphen, a newline): each was read as something by at least one screen reader, or, while selected, made JAWS say "selection deleted".
- **`ariaNotify`, alone or chosen by platform**: rejected because it fails in Safari on macOS and ChromeVox ignores it. Its one advantage in the lab, speaking repeats in VoiceOver with Chrome, is matched by the alternating no-break space.

## Consequences

- The screen reader's own read-line and read-character commands don't say the math. Commands for reviewing it have to come from the input.
- What the textarea holds is free for another use, such as braille text in a braille mode, as Desmos does.
- The input has to tell whether it's running on Windows.
- Not yet checked: VoiceOver on iOS, ChromeVox and TalkBack.

## Amendment (2026-10-19): spare characters for touch screen readers

With VoiceOver on iOS and no hardware keyboard, the only way to move the caret is a rotor swipe up or down, by character or by word. The swipe moves through the textarea's own text, which with a single zero-width space is nothing, so the caret never moved. The textarea now holds **four zero-width spaces with the caret between the second and third**. A swipe moves the textarea's caret off the middle. The input turns a move left into the Left arrow's caret move and a move right into the Right arrow's, so it's announced like any other caret move, including "start" and "end" at the edges. Then it puts the textarea's caret back in the middle. In the screen reader lab, VoiceOver on iOS played its click, then spoke the announcement, with nothing read for the spare characters and nothing doubled. Rotor moves by word act the same as by character: one bead per swipe.

Safari on iOS fires no `selectionchange` when VoiceOver moves the textarea's caret, so the input checks the textarea's selection itself, by polling, while the textarea has focus.

VoiceOver on iOS offers no text selection on the rotor, so selecting by touch isn't supported; it needs a hardware keyboard.

### Consequences

- On desktop screen readers the spare characters change nothing: focusing, typing, arrows, Backspace, the screen reader's own read-character and read-line commands, and copy, cut and paste all behave as they did with one zero-width space. TalkBack is untested.
- Tapping on the drawn math to place the caret wasn't tried.
