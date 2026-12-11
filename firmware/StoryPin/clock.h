// The date. The board has no clock chip, so: the system clock runs in UTC
// with a fixed offset for local time; the time is saved to flash every few minutes and restored as a
// floor after a power-off; install.sh, push.py and (in update mode) the internet set it properly.
#pragma once
#include <Arduino.h>

void clockBegin();                       // restore the offset and, when the clock is unset, the saved time
void clockSet(time_t utc, long offset, bool test = false);  // offset: seconds east of UTC; test: not saved
void clockSetLocal(time_t utc);          // by hand on the charm: a real time, our offset kept, saved
void clockSave();                        // call every ~10 min and before the screen goes dark; skipped on a test date
bool clockOk();                          // false until something has set a date in 2026 or later
void clockNet();                         // on Wi-Fi: ask internet time servers; keeps our offset
