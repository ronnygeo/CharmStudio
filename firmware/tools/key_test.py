#!/usr/bin/env python3
"""Watch the side buttons over USB serial while someone presses them.

    python3 tools/key_test.py [seconds]             default 30
    python3 tools/key_test.py 90 --ble              Bluetooth pairing instead: every [sec] and [ble] line
    PORT=/dev/ttyACM0 python3 tools/key_test.py     pick a specific serial port

Prints every key event the charm logs: each debounced level change on GPIO 0 (BOOT) and GPIO 3 (PWR),
each press it recognised, and sleep/wake lines. Try, in turn:
a short BOOT press (back), a short PWR press (main action), both held 3 s (settings), either held 3 s
(sleep; the USB port drops, press a button to wake it and run this again to see the wake reason).
Expected for PWR: "[key] pin=3 level=high pressed=1" on press, "level=low pressed=0" on release.
Nothing at all for PWR while BOOT works = GPIO 3 does not see the key.
"""
import glob
import os
import sys
import termios
import time

args = [x for x in sys.argv[1:] if not x.startswith("--")]
secs = float(args[0]) if args else 30
env_port = os.environ.get("PORT")
ports = [env_port] if env_port else (glob.glob("/dev/cu.usbmodem*") + glob.glob("/dev/ttyACM*") + glob.glob("/dev/ttyUSB*"))
if not ports or not os.path.exists(ports[0]):
    sys.exit("no charm on USB (plug it in; if it is asleep, press BOOT first, or set PORT=/dev/...)")
fd = os.open(ports[0], os.O_RDWR | os.O_NOCTTY | os.O_NONBLOCK)
a = termios.tcgetattr(fd)
a[3] &= ~(termios.ICANON | termios.ECHO)
termios.tcsetattr(fd, termios.TCSANOW, a)
KEYS = ("[key]", "[buttonPoll]", "[buttonsBegin]", "[goodNight]", "[boardSleep]", "wake=", "poweron", "[openSettings]")
if "--ble" in sys.argv:
    KEYS = ("[sec]", "[ble]", "[command]")
print(f"listening on {ports[0]} for {secs:.0f} s: press the buttons now")
buf, end = b"", time.time() + secs
try:
    while time.time() < end:
        try:
            buf += os.read(fd, 4096)
        except BlockingIOError:
            time.sleep(0.05)
        except OSError:
            print("(USB port gone: the charm is asleep or off)")
            break
        *lines, buf = buf.split(b"\n")
        for line in lines:
            t = line.decode(errors="replace").strip()
            if any(k in t for k in KEYS):
                print(time.strftime("%H:%M:%S"), t)
finally:
    os.close(fd)
