// REF: CONTRACTS §2n — two more ways to find (v1.20): "hold" (a finger kept on the spot while a ring fills) and
// "closer" (each tap walks the picture in toward the spot). Drawn from the frame on show: nothing stored.
#pragma once
#include <Arduino.h>

void findLoop();                                   // every loop pass: times a held finger on a "hold" find
void findCloser(int16_t x, int16_t y, int k, int need);   // stage.cpp: tap k of need on a "closer" find
void findReset();                                  // stage.cpp: a new scene or page: back to the whole picture
void findApply(uint16_t *fb, int w, int h);        // spvShow, before the overlays: the walk in, and the hold ring
