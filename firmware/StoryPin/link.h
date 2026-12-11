// What the phone's commands do, the status it reads, and the pairing code on screen (ble.h carries them).
#pragma once
#include <Arduino.h>

void linkLoop();                          // run queued commands, refresh status, show or clear the pairing code
void linkRun(const char *line);           // one command (BLE, or "C <command>" over USB for tests)
bool linkPairing();                       // the pairing code is on screen: the story waits
void linkClock(time_t utc, long offset, bool test = false);  // set the date (USB, BLE), open that day; test: not saved
void wakeScreen(bool withBanner);         // a dark screen on again; the banner as on a touch
