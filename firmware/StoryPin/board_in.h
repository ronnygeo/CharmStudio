#pragma once
// Shared by board.cpp and sleep.cpp only; the rest of the firmware uses board.h.
bool sleepRecheckDue();                 // a quiet 30 s look after a sleep with GPIO 3 falsely high (v1.27)
void sleepAgain();                      // back to deep sleep before the panel is up (started by the charger)
void noteWake();                        // the wake's cause, counted; a key wake from Off starts as usual
void boardTouchSleep();                 // the touch chip asleep
void screenSleep();                     // the frame black, the panel off and held in reset until boardBegin
