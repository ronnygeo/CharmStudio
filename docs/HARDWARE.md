# The board

One board is supported: the **Waveshare ESP32-S3-Touch-AMOLED-1.75C**, the version in its own round case.

## Shopping list

| Item | Notes |
|---|---|
| The board | buy the **1.75C** model; sibling boards have different pins |
| USB-C **data** cable | charge-only cables are a common reason a board "isn't there" |
| LiPo cell, 3.7 V, protected (optional) | MX1.25 2-pin. Check polarity and read [BATTERY.md](../firmware/BATTERY.md) first. The firmware's charge settings assume about 500 mAh rated at 0.5 A |
| 5 V USB charger | for charging and firmware updates |

## What is on it

Facts below were read from the vendor's schematic and example code. Vendors revise boards, so check yours.

| Part | Chip | Where |
|---|---|---|
| Processor | ESP32-S3R8, 8 MB octal PSRAM | |
| Flash | 32 MB (the schematic label says 16 MB; `esptool flash-id` settles it) | |
| Display | CO5300, 466 × 466 AMOLED, QSPI | CS 12, SCLK 38, D0-D3 4/5/6/7, RST 1 |
| Touch | CST9217, I2C `0x5A` | SDA 15, SCL 14, INT 11, RST 2 |
| Power chip | AXP2101, I2C `0x34` | its interrupt line is **not** wired to the processor |
| Motion | QMI8658, I2C `0x6B` | INT1 on GPIO 21 (unused by this firmware) |
| Speaker codec and amp | ES8311 (I2C `0x18`), NS4150B | MCLK 16, BCLK 9, LRCK 45, data out 8, amp enable 46 |
| Microphones | 2 MEMS into ES7210, I2C `0x40` | data in 10 |
| Small key | BOOT | GPIO 0 |
| Big key | PWR, to the power chip and through a transistor | read on GPIO 3 |

There is **no clock chip, no backup cell, no SD slot, no vibration motor and no LED**. The AXP2101 thermistor on the
board measures the circuit board, not the cell.

Spare test pads: GPIO 17, 18, 39-44, I2C, 3V3, VBUS and ground. GPIO 17 and 18 can wake the chip from deep sleep,
which makes them the natural place for an add-on button or sensor.

## Case and wearing

The board comes in a case with the two keys on the side. No custom case or strap files are included here. If a
young child will wear it: use a breakaway cord, supervise, and keep the case closed.

## Vendor material

The board's schematic and demo code are published by Waveshare; search their wiki for the exact model name. None
of it is copied into this repository except where [THIRD_PARTY.md](../THIRD_PARTY.md) says so.
