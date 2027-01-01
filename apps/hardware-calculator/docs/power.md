# Power

## Decided

- **A rechargeable battery**, not replaceable ones.
- **Lithium** chemistry.
- **A backlight of constant brightness**, which doesn't fade as the battery drains.
- **No radio.**

[decisions.md](decisions.md) has the reasons.

## Design rules

1. **One 3.3 V rail for all the chips.** Prefer parts that run at 3.3 V, so that no level shifters are needed.
2. **A regulator makes a steady 3.3 V** from the battery, and must suit the battery's voltage range.
3. **Design for peaks in current, not only the average**, so the 3.3 V rail never dips far enough to reset the processor.
4. **The backlight has its own supply**, apart from the 3.3 V rail. Its LEDs need about 3.2 V with their current limited, and 3.3 V leaves no headroom for that.
5. **The firmware shuts down before the battery reaches its safe minimum.**

## What this means for the calculator

- It needs a safe charging circuit built in.
- The battery must be protected from charging too far and from draining too far, including over a summer in storage.
- It must know its battery level, at least well enough to shut down safely.

## Backlight

A lithium cell runs from 4.2 V down to 3.0 V. For most of that it's above the LEDs' ~3.2 V, so a constant-current circuit can drive them straight from the battery, with PWM for dimming. Headroom shrinks near the end of the charge, so check the brightness there. A charge-pump driver can raise the voltage, which a constant-current sink can't.

## Battery size

The working estimate is one cell of 1,500–2,000 mAh, for 10–15 hours of screen time a week. It assumes the whole calculator draws about 0.25 W.

That's probably low at full brightness. The 3.2″ backlight alone takes 90–100 mA, and through a constant-current sink at 3.7 V that's about 0.35 W. So the estimate depends on a dimmed backlight:

| Average draw | 10 hours  | 15 hours  |
| ------------ | --------- | --------- |
| 0.25 W       | 680 mAh   | 1,010 mAh |
| 0.45 W       | 1,220 mAh | 1,820 mAh |

These are at 3.7 V, with no allowance for regulator losses, aging or the charge left at shutdown. Measure the current on the breadboard at several brightnesses before choosing a cell.

## Later: a classroom dock

A dock would charge calculators and record which one is docked, by ID, and when, to catch any that leave the room. It has to survive hasty, careless use without damage to it or the calculator. This is a long-term goal.
