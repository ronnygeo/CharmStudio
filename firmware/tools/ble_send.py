#!/usr/bin/env python3
"""Talk to the charm over Bluetooth from this Mac (apps/CONTRACTS.md section 3).

    tools/.venv/bin/python tools/ble_send.py scan
    tools/.venv/bin/python tools/ble_send.py status
    tools/.venv/bin/python tools/ble_send.py "fx dragon" "sound bark" ping
    tools/.venv/bin/python tools/ble_send.py --watch 30          print status and replies for 30 s

First time: the charm shows a 6-digit code and macOS asks for it (a system dialog); after that the Mac is
bonded and reconnects without it. Every characteristic is encrypted, so nothing is read before pairing.
Setup once: python3 -m venv tools/.venv && tools/.venv/bin/pip install bleak
The terminal running this needs Bluetooth permission (System Settings > Privacy & Security > Bluetooth);
without it macOS kills the process (exit 134, "abort").
"""
import argparse
import asyncio
import sys

from bleak import BleakClient, BleakScanner

SVC = "deb240e4-5429-4c07-a4e2-4fbbbcaaac39"
STATUS = "deb240e4-5429-4c07-0001-4fbbbcaaac39"
COMMAND = "deb240e4-5429-4c07-0002-4fbbbcaaac39"
REPLY = "deb240e4-5429-4c07-0003-4fbbbcaaac39"

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument("commands", nargs="*", help='"scan", "status", or command lines such as "fx dragon"')
ap.add_argument("--name", default="StoryCharm")
ap.add_argument("--watch", type=float, default=0, help="seconds to keep listening after the commands")
ap.add_argument("--timeout", type=float, default=15)
ap.add_argument("--pair-wait", type=float, default=60, help="seconds to keep retrying the first read while pairing")
a = ap.parse_args()


async def find():
    print(f"scanning for {a.name} ...")
    dev = await BleakScanner.find_device_by_filter(
        lambda d, ad: d.name == a.name or (ad.local_name == a.name) or SVC in (ad.service_uuids or []), timeout=a.timeout)
    if not dev:
        sys.exit(f"no {a.name} found: is the charm's screen awake? (it advertises only then)")
    return dev


async def main():
    if a.commands == ["scan"]:
        for d, ad in (await BleakScanner.discover(timeout=a.timeout, return_adv=True)).values():
            if SVC in (ad.service_uuids or []) or ad.local_name == a.name:
                print(d.address, ad.local_name, ad.rssi, "dBm")
        return
    dev = await find()
    async with BleakClient(dev, timeout=a.timeout) as c:
        print("connected", dev.address, "mtu", c.mtu_size)
        replies = asyncio.Queue()
        # macOS pairs here: the charm asks for security on connect and an encrypted read brings up the code
        # dialog. A read that races the pairing fails (ATT 5/15); keep trying while the code is typed in.
        end = asyncio.get_event_loop().time() + a.pair_wait
        while True:
            try:
                print("status:", (await c.read_gatt_char(STATUS)).decode(errors="replace"))
                break
            except Exception as e:
                print(f"status read failed: {type(e).__name__}: {e!r}")
                if not c.is_connected or asyncio.get_event_loop().time() > end:
                    sys.exit("pairing did not complete (see the error above; is the code on the charm's screen?)")
                await asyncio.sleep(2)
        await c.start_notify(REPLY, lambda _, d: replies.put_nowait(d.decode(errors="replace")))
        await c.start_notify(STATUS, lambda _, d: print("status:", d.decode(errors="replace")))
        for line in a.commands:
            if line == "status":
                continue
            await c.write_gatt_char(COMMAND, line.encode(), response=True)
            try:
                print(">", line, "->", await asyncio.wait_for(replies.get(), 5))
            except asyncio.TimeoutError:
                print(">", line, "-> (no reply)")
        if a.watch:
            end = asyncio.get_event_loop().time() + a.watch
            while (left := end - asyncio.get_event_loop().time()) > 0:
                try:
                    print("reply:", await asyncio.wait_for(replies.get(), left))
                except asyncio.TimeoutError:
                    break


asyncio.run(main())
