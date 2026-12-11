# Battery and heat

Values below are for the Waveshare 1.75C board (power chip AXP2101) with a 3.7 V LiPo. **Verified** means read
from the schematic, the libraries or the vendor's code. **Unmeasured** means an estimate you should check on your
own unit. If a charm will be in a child's hands, read this before plugging a cell in.

## Before plugging a cell in

1. **Read the cell:** capacity (mAh), voltage (3.7 V nominal, 4.2 V full) and whether it has a protection board
   (often marked PCM). No separate protection chip was found on the board's schematic (unmeasured), so use a cell
   with its own. Do not use an unprotected cell in a child's device.
2. **A 3.8 V / 4.35 V (high-voltage) cell needs a different charge setting.** The firmware charges to 4.2 V.
3. **Check the plug polarity** (MX1.25, 2-pin, verified). Cells with this plug are wired both ways round.
   Match red and black to the + and − beside the socket. A reversed cell can destroy the power chip.
4. **Check the fit:** not bent, not squeezed by screws, not pressed by parts.

## What the firmware sets (`StoryPin/src/boards/waveshare_amoled_175c/power.cpp`)

Chosen for a 500 mAh cell rated at 0.5 A. **Change these for a different cell.**

| Setting | Value |
|---|---|
| Charge voltage | 4.2 V |
| Charge current | 300 mA (0.6C) |
| Heat guard | over 45 °C on the power chip: 200 mA; back to 300 mA under 40 °C |
| Pre-charge current | 25 mA |
| Low battery | under 20%: dimmer screen, red battery mark, a "please charge" line |
| Empty | 3% or less and under 3.5 V, two readings in a row: save the date, switch off |
| Start-up floor | on battery under 3.5 V, or after four brownout restarts in a row: say so, switch off |
| Start-up order | power chip, dark screen, amp, brightness in steps, then radio, so peaks never stack |

The board's thermistor input is left off, so heat is judged from the power chip's own die temperature.

## Sleep and off

- Untouched 1 minute: dim. 2 minutes: deep sleep on battery, screen off on USB. A linked phone or the optional
  always-on face holds it awake.
- Either key held 3 s: sleep. Any key press wakes it.
- Big key held 10 s: the power chip cuts power. Hold it 2 s to start again.
- The board has no clock chip and no backup cell. The date survives sleep, but a full power-off can lose time
  until the next phone connection, push or `./install.sh --clock`.

## Firmware updates

Firmware is only written on USB power. Battery percentage is not trusted for this: a worn cell can read 50% and
still collapse under Wi-Fi load.

## Not measured

Current draw, battery life and case temperature have not been measured with a meter. A guess is 2.5 to 5 hours of
continuous play on 500 mAh. Before handing one to a child: play looping video for 30 minutes while charging with
the case closed, and feel the case.

## Household rules

- Use a normal 5 V USB charger or a computer.
- Never charge under bedding or a pillow.
- If the cell swells or smells, or the case gets hot: unplug, stop using it, replace the cell.
- Keep the case closed. The board has exposed pads.
