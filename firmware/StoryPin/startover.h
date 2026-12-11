#pragma once
#include <Arduino.h>
// Settings > More > Start over (CONTRACTS §2ac, v1.27): the choice between today's story and the story from the top.
bool overOpen();                         // the choice is showing
void overShow();                         // draw it (the Start over pill)
void overClose();                        // settings opened again: the choice goes
bool overTap(int16_t x, int16_t y);      // false: Cancel, back to More; a choice restarts and never returns
