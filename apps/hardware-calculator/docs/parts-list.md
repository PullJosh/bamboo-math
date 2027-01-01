# Parts for the breadboard prototype

From December 9, 2026. Prices are approximate, so check them and stock before ordering. This assumes a plain Pico 2, a rechargeable lithium battery and the 3.2″ screen, whose size isn't final.

## Processor and debugging

| Item                                    | Quantity | Price  | Notes                                              |
| --------------------------------------- | -------- | ------ | -------------------------------------------------- |
| Raspberry Pi Pico 2 with headers, not W | 1–2      | $7.50  | Adafruit #6328, PiShop or SparkFun. A spare helps. |
| Raspberry Pi Debug Probe                | 1        | $12    |                                                    |
| Micro-USB data cable, for the Pico      | 1–2      | $5–8   | It must carry data. Charge-only cables won't work. |
| USB hub or adapter                      | 1        | $10–20 | Only for a computer with nothing but USB-C.        |

## Display

From BuyDisplay, which ships from China, so order early. First ask the questions in [display.md](display.md#questions-for-buydisplay).

| Item                                                                   | Quantity | Price          | Notes                                      |
| ---------------------------------------------------------------------- | -------- | -------------- | ------------------------------------------ |
| ER-TFT032IPS-3.2-4334 module, capacitive touch, pin header, 4-wire SPI | 1        | $13.39 + $5.16 | Stage 1.                                   |
| ER-TFT032IPS-3.2 bare panel, capacitive touch with connector           | 1        | $8.97 + $5.16  | Stage 2, a rehearsal for the final board.  |
| 40-pin 0.5 mm ZIF connector                                            | 2–3      | $0.17          | Spares for later.                          |
| ER-TFTM028IPS-4 module (2.8″), capacitive touch, SPI                   | 1        | $10.84 + $5.31 | Optional, to compare sizes in person.      |
| 40-pin 0.5 mm FPC to 2.54 mm breakout                                  | 1–2      | $5–10          | Stage 2. It must suit a top-contact panel. |

## Keypad

| Item                               | Quantity | Price | Notes                                                               |
| ---------------------------------- | -------- | ----- | ------------------------------------------------------------------- |
| 4×4 membrane keypad                | 1        | $5    | For learning to scan a matrix.                                      |
| 6×6 mm tactile buttons with caps   | 1 pack   | $7    |                                                                     |
| 1N4148 diodes, through-hole        | 1 pack   | $5    | One for each key.                                                   |
| TCA8418 keypad controller breakout | 1        | $5.95 | Adafruit #4918. Try it once direct scanning works. Needs soldering. |

## Power

| Item                                                 | Quantity | Price  | Notes                                                                                     |
| ---------------------------------------------------- | -------- | ------ | ----------------------------------------------------------------------------------------- |
| bq24074 USB-C lithium charger with load sharing      | 1        | $14.95 | Adafruit #4755. Its LOAD output feeds the Pico's VSYS. Needs soldering.                   |
| 3.7 V lithium battery, ~2,000 mAh, protected, JST-PH | 1        | $12.50 | Adafruit #2011 or similar. **Check the plug's polarity.** 1,000–1,200 mAh is enough here. |
| 1N5817 Schottky diodes                               | 1 pack   | $4     | Between the charger and VSYS, so the Pico's USB doesn't feed back into the battery.       |
| USB-C cable, for the charger                         | 1        | $5–8   |                                                                                           |

## Basic components

| Item                                                   | Quantity | Price | Notes                                      |
| ------------------------------------------------------ | -------- | ----- | ------------------------------------------ |
| Resistors, 1/4 W, including 1 Ω, 10 Ω and 4.7 kΩ       | 1 kit    | $8–10 | Battery sensing, LEDs, I²C pull-ups.       |
| Capacitors: 0.1 µF and 10 µF ceramic, and electrolytic | 1 kit    | $8–12 | Decoupling for the bare panel.             |
| 5 mm LEDs                                              | 1 pack   | $5    | Debugging, and trying out a status light.  |
| MCP6002 op-amp (DIP-8) and 2N2222 transistors          | A few    | $5    | Stage 2, for a constant-current backlight. |
| Breadboards, 830 points                                | 2        | $10   |                                            |
| Jumper wires: male-male, male-female, female-female    | 1 kit    | $8    |                                            |
| Pre-cut solid-core jumpers                             | 1 kit    | $8    |                                            |

## Tools

- A multimeter ($20–30), also used to measure current for choosing a battery.
- Flush cutters, wire strippers, fine tweezers and a parts organizer (about $35).
- For soldering (about $75–105): an iron such as a Pinecil, which needs a USB-C supply of 45 W or more; 0.8 mm rosin-core solder; a flux pen; a tip cleaner and stand; safety glasses; and a small fan or fume extractor.

## Total

About $320–400 before shipping: $190–230 in parts, $55–65 in tools and $75–105 for soldering.
