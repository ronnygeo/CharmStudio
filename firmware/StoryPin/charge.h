// The battery on screen: a 3 s badge when USB is plugged in or out, a pulsing gold bolt at the top rim while
// charging, a small red battery there below 20% on battery. Drawn over the picture band only, after each
// video frame (so a clip never erases it), never in the caption band; nothing while dark or asleep.
#pragma once
#include <Arduino.h>

void chargeLoop(bool awake);             // reads the power chip every 5 s while awake; logs every change
void chargeOverlay();                    // after a video frame: the badge, the bolt or the low mark
const char *chargeText(char *out, size_t n);   // "80% Charging" / "Full" / "On battery" / "No battery" (settings)
