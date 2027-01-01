# Display

Two candidate screens from BuyDisplay, each sold as a bare panel and as a module (the same size of panel on a board with pin headers). Neither has been chosen. 3.2″ is preferred.

Prices are from December 2026. Specifications come from BuyDisplay's product pages and datasheets.

| Screen          | Product page                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 2.8″ bare panel | [ER-TFT028A2-4](https://www.buydisplay.com/2-8-inch-240x320-ips-tft-lcd-display-panel-optional-touch-panel-wide-view)    |
| 2.8″ module     | [ER-TFTM028IPS-4](https://www.buydisplay.com/ips-2-8-inch-tft-touch-shield-for-arduino-w-capacitive-touch-screen-module) |
| 3.2″ bare panel | [ER-TFT032IPS-3.2](https://www.buydisplay.com/3-2-inch-240x320-ips-tft-lcd-display-optl-capacitive-touchscreen-st7789)   |
| 3.2″ module     | [ER-TFT032IPS-3.2-4334](https://www.buydisplay.com/3-2-inch-240x320-ips-tft-lcd-module-for-arduino-and-raspberry-pi)     |

## What they share

- 320 × 240 in color, on an IPS panel with good viewing angles.
- Optional capacitive touch that follows two fingers, so pinching to zoom is possible.
- An SPI interface, and driver chips that Rust supports well.
- A 2.5–3.3 V panel supply, so 3.3 V works but is the maximum.
- A backlight that needs about 3.2 V, 3.4 V at most.
- A TE (tearing effect) pin, for drawing in step with the screen's refresh.

## Side by side

|                               | 2.8″                                           | 3.2″                                               |
| ----------------------------- | ---------------------------------------------- | -------------------------------------------------- |
| Size, seen at life size       | Satisfactory, like a TI-84 Plus CE or NumWorks | Luxurious, like a TI-Nspire CX                     |
| Active area                   | 57.6 × 43.2 mm                                 | 64.8 × 48.6 mm (27% larger)                        |
| Outline of the bare panel     | 69.3 × 50.2 mm                                 | 77.7 × 55.04 mm                                    |
| Thickness with touch          | 4.3 mm                                         | 4.1–4.2 mm                                         |
| Contrast                      | 500:1                                          | 800:1                                              |
| Brightness                    | 350 cd/m²                                      | 380 (bare) or 330 (module) cd/m²                   |
| Backlight current             | 70 mA typical, 80 mA maximum                   | 90 mA typical, 100 mA maximum; drawings say 120 mA |
| Display driver                | ILI9341                                        | ST7789                                             |
| Touch controller              | FT6206                                         | FT6236                                             |
| Connectors on the bare panel  | 50-pin display, plus 6-pin touch               | One 40-pin for both                                |
| SPI mode pins (4-wire)        | IM3–IM0 = 1110                                 | IM2–IM0 = 110                                      |
| TE pin on the bare panel      | 39                                             | 8 (named FMARK)                                    |
| Bare panel + capacitive touch | $7.08 + $5.36                                  | $8.97 + $5.16                                      |
| Module + capacitive touch     | $10.84 + $5.31                                 | $13.39 + $5.16                                     |

The flat cables have a 0.5 mm pitch and top contacts.

## Tradeoffs

- **Size and look:** 3.2″ is bigger with higher contrast. 2.8″ matches today's popular calculators and makes a smaller device.
- **Power:** at the same brightness, the 3.2″ backlight should draw about 25% more. The datasheets disagree enough to put that anywhere from 0 to 50%. Across the whole calculator the difference is smaller.
- **Circuit board:** 3.2″ needs one connector and 2.8″ needs two.
- **Driver chip:** both are well supported, but their SPI speed limits may differ. See below.

LCD power doesn't depend on what's drawn, so a dark theme saves nothing. Dimming the backlight does.

## Speed over SPI

A full frame is 320 × 240 pixels at 16 bits each, or 1.23 Mbit. Redrawing all of it takes at least:

| Frame rate | SPI clock |
| ---------- | --------- |
| 30 fps     | 36.9 MHz  |
| 60 fps     | 73.7 MHz  |

That leaves little or no room at 30 fps:

- **The RP2350:** its SPI hardware divides its clock by even numbers. From the default 150 MHz that gives 75 MHz or 37.5 MHz and nothing between, and 37.5 MHz is just over 30 fps. Another system clock, or PIO in place of the SPI hardware, would give other speeds.
- **The ST7789:** copies of its datasheet disagree on the shortest write cycle. Some say 66 ns (about 15 MHz, or 12 fps) and some say 16 ns (62.5 MHz, or 50 fps). It may depend on the variant, and BuyDisplay's datasheet says only "ST7789".
- **The ILI9341:** its limit hasn't been checked. Look up the write cycle in the 4-line SPI timing table.

Redrawing only the part of the screen that changed needs less, but panning a graph changes nearly all of it. Measure this on the first breadboard, before choosing SPI for the final design.

## Ordering a module

- Modules ship set for 3.3 V and a 16-bit parallel interface. Choose "Pin Header Connection – 4-wire SPI", and ask BuyDisplay to confirm that it will ship set for SPI.
- The header is 40 pins in two rows, 2.54 mm apart. Female-to-male jumpers connect it to a breadboard.
- Skip the flash, font chip and SD card.

### Jumpers

The touch interrupt shares header pin 39 with the flash chip's HOLD, and jumpers choose between them. The datasheets contradict themselves about which:

- **3.2″ module:** the pin table says J13 shorted and J14 open, but the board drawing has no J13 or J14. The jumper table says J7, J9, J10 and J11 shorted and J8 open, and those are all on the drawing, so the jumper table is probably right.
- **2.8″ module:** the pin table says the same about J13 and J14, and that drawing stops at J12. Its jumper table doesn't cover touch.

For 4-wire SPI:

- **3.2″ module:** J2, J3 and J4 shorted; J1, J5 and J6 open. A note elsewhere in the datasheet says to short J5 for a 3.3 V supply, which conflicts with this.
- **2.8″ module:** J2, J3, J4 and J5 shorted; J1, J6, J7 and J8 open.

Some resistors change too, so ask for SPI when ordering instead of converting a board by hand.

### Header pins for SPI and capacitive touch

These are the same on both modules.

| Pin   | Use                                     |
| ----- | --------------------------------------- |
| 1, 40 | Ground                                  |
| 2     | Power                                   |
| 21    | Reset (also reset by the board itself)  |
| 22    | TE                                      |
| 23    | Display chip select                     |
| 24    | Display SPI clock                       |
| 25    | Data/command                            |
| 27    | Display data in                         |
| 28    | Display data out                        |
| 29    | Backlight: high is on, low is off       |
| 30    | Touch I²C clock                         |
| 31    | Touch I²C data                          |
| 39    | Touch interrupt, with the jumpers above |

Pins 32–34 are a separate SPI bus for the SD card, flash and font chip. They aren't the display's.

## Ordering a bare panel

- Choose "Capacitive Touch Panel with Connector", and add the matching ZIF connectors.
- Buy 0.5 mm breakout adapters separately: 40-pin for 3.2″, or 50-pin and 6-pin for 2.8″.

## Questions for BuyDisplay

1. Will the module ship set for 4-wire SPI, with the capacitive touch interrupt on pin 39? Which jumpers do that, given that J13 and J14 aren't on the drawing?
2. On the 3.2″ module, should J5 be open for SPI, or shorted for a 3.3 V supply?
3. Which variant of the ST7789 does the 3.2″ panel use, and what's its fastest SPI write clock?
4. Does the 3.2″ backlight take 90–100 mA or 120 mA? Is the difference between 330 and 380 cd/m² only in the measurement?
5. Are the bare panel's glass and touch panel identical to the module's?
