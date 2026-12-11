// The start-up timeline (millis since boot) for "S": when each step of setup ran and when the banner's
// picture and voice first reached the screen and speaker. Each name is marked once.
#pragma once
#include <stdint.h>

void bootMark(const char *name);
void bootSlow(const char *name, uint32_t ms);   // the worst single wait of that kind in the first 10 s
void bootLog();
