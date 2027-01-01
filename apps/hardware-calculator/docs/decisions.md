# Decisions

What's been decided, why, and what would reopen it. Open questions are at the end.

## Decided

**Screen resolution: 320 × 240** (December 7, 2026). It's the standard option at both 2.8″ and 3.2″.

**Power: a rechargeable battery** (December 7, 2026). Replacing AAA batteries in classroom calculators is a major annoyance. See [power.md](power.md).

**Battery chemistry: lithium** (December 13, 2026). It's the standard choice for handheld devices. Its 3.0–4.2 V range suits a 3.3 V design, and for most of its charge it's above the ~3.2 V the backlight needs. See [power.md](power.md).

**Backlight: constant brightness** (December 7, 2026). It's much nicer to use than a backlight that fades as the battery drains, for very little cost.

**No radio** (December 9, 2026). Nothing in the requirements needs one. Leaving it out simplifies the design and keeps an exam-legal version possible. Reopen if a must-have feature needs wireless.

**Processor: start with the RP2350** (December 9, 2026, tentative). It's cheap enough for the under-$50 goal and has good tooling, and the Pico 2 is an inexpensive way to try it. Reopen if benchmarks show it can't graph at 30 fps.

**Breadboard board: a plain Pico 2 with headers** (December 9, 2026). The design has no radio, so the non-wireless board matches the final hardware. Reading the battery voltage is also simpler on it.

## Ruled out

- **A 3.5″ screen.** Seen at life size, it was more than the calculator needs.

## Open

- **Screen size:** 3.2″ (preferred) or 2.8″ (an acceptable fallback). See [display.md](display.md).
- **Display connection:** SPI or parallel. SPI may be only just fast enough for 30 fps. Parallel is needed for 60 fps but uses more pins. See [display.md](display.md#speed-over-spi).
- **Chip package:** RP2350A (30 GPIOs) or RP2350B (48 GPIOs), and whether to use a keypad controller. A parallel display makes this tighter.
- **Backlight circuit:** a constant-current sink or a charge-pump LED driver.
- **Regulator:** LDO or buck-boost.
- **Battery size:** roughly 1,500–2,000 mAh, to be confirmed by measuring current on the breadboard. See [power.md](power.md#battery-size).
- **Dock data link:** pogo pins carrying USB, or something else.
