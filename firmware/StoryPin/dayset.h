// Set the day by hand (no phone, lost date): both side buttons held 2 s, or Settings › Day. Big button or +
// = next day, small or − = the day before, small held 1.5 s or Done = save, both held again = cancel.
#pragma once
#include <Arduino.h>

extern bool daySetting;
void openDaySet(bool fromSettings);
void daySetStep(int dir);           // +1 / -1 day
void daySetClose(bool save);        // save: the clock set to that day, today's chapter opened
void daySetTap(int16_t x, int16_t y);
